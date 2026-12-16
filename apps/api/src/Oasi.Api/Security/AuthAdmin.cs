using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Oasi.Api.Security;

public enum AccountOutcome { Created, Exists, WeakPassword, Unavailable }

public sealed record AccountResult(AccountOutcome Outcome, Guid? UserId = null, string? Message = null);

/// <summary>
/// Creazione degli account (Supabase Auth, API di amministrazione) per chi accetta un invito:
/// l'email è quella dell'invito ed è già confermata, la password la sceglie la persona.
/// Così non serve un'email di conferma per entrare la prima volta.
/// </summary>
public interface IAuthAdmin
{
    Task<AccountResult> CreateUser(string email, string password, CancellationToken ct = default);
}

/// <summary>Chiave segreta del progetto (Auth:ServiceKey o, se manca, Storage:ServiceKey): usata solo dal server.</summary>
public sealed class SupabaseAuthAdmin(HttpClient http, IConfiguration config, ILogger<SupabaseAuthAdmin> log) : IAuthAdmin
{
    public async Task<AccountResult> CreateUser(string email, string password, CancellationToken ct = default)
    {
        var url = (config["Auth:SupabaseUrl"] ?? config["Storage:SupabaseUrl"])?.TrimEnd('/');
        var key = config["Auth:ServiceKey"] ?? config["Storage:ServiceKey"];
        if (string.IsNullOrWhiteSpace(url) || string.IsNullOrWhiteSpace(key)) return new(AccountOutcome.Unavailable);

        using var req = new HttpRequestMessage(HttpMethod.Post, $"{url}/auth/v1/admin/users")
        {
            Content = JsonContent.Create(new { email, password, email_confirm = true }),
        };
        req.Headers.Add("apikey", key);
        if (key.StartsWith("eyJ", StringComparison.Ordinal)) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", key);
        using var res = await http.SendAsync(req, ct);
        var body = await res.Content.ReadAsStringAsync(ct);
        if (res.IsSuccessStatusCode)
        {
            using var doc = JsonDocument.Parse(body);
            return new(AccountOutcome.Created, doc.RootElement.GetProperty("id").GetGuid());
        }
        var lower = body.ToLowerInvariant();
        if (lower.Contains("email_exists") || lower.Contains("already been registered") || lower.Contains("already registered"))
            return new(AccountOutcome.Exists);
        if (lower.Contains("weak_password") || lower.Contains("password"))
            return new(AccountOutcome.WeakPassword, Message: "Password troppo debole: usane una più lunga, con lettere e numeri.");
        log.LogError("Creazione account non riuscita ({Status})", (int)res.StatusCode);
        return new(AccountOutcome.Unavailable);
    }
}
