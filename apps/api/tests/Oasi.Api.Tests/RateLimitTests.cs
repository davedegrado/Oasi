using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;

namespace Oasi.Api.Tests;

/// <summary>Sicurezza (SEC-05): limite di frequenza delle richieste, per utente, per IP e sugli inviti.</summary>
[Collection("api")]
public sealed class RateLimitTests(ApiFixture api)
{
    private WebApplicationFactory<Program> Limited() => api.WithWebHostBuilder(b => b.ConfigureAppConfiguration(c => c.AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["RateLimits:UserPerMinute"] = "5",
        ["RateLimits:AnonymousPerMinute"] = "3",
        ["RateLimits:SensitivePer10Minutes"] = "2",
    })));

    private static HttpClient Client(WebApplicationFactory<Program> f, Guid? user = null, string? ip = null)
    {
        var c = f.CreateClient();
        c.DefaultRequestHeaders.Add("Origin", $"https://{Seed.OasiHost}");
        if (ip is not null) c.DefaultRequestHeaders.Add("CF-Connecting-IP", ip);
        if (user is { } u) c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", ApiFixture.Token(u));
        return c;
    }

    [Fact]
    public async Task Oltre_il_limite_l_utente_riceve_429_mentre_gli_altri_continuano()
    {
        using var f = Limited();
        var giulia = Client(f, Seed.Giulia);
        var codes = new List<HttpStatusCode>();
        for (var i = 0; i < 7; i++) codes.Add((await giulia.GetAsync("/v1/classes")).StatusCode);
        Assert.Equal(5, codes.Count(c => c == HttpStatusCode.OK));
        var limited = await giulia.GetAsync("/v1/classes");
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
        Assert.True(limited.Headers.Contains("Retry-After"));
        Assert.Equal("too_many_requests", (await limited.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>()).GetProperty("type").GetString());
        // Un altro utente non è toccato; il controllo di salute non è limitato
        Assert.Equal(HttpStatusCode.OK, (await Client(f, Seed.Sofia).GetAsync("/v1/classes")).StatusCode);
        for (var i = 0; i < 10; i++) Assert.Equal(HttpStatusCode.OK, (await giulia.GetAsync("/health")).StatusCode);
    }

    [Fact]
    public async Task Senza_accesso_il_limite_vale_per_indirizzo_IP()
    {
        using var f = Limited();
        var a = Client(f, ip: "203.0.113.10");
        for (var i = 0; i < 3; i++) Assert.NotEqual(HttpStatusCode.TooManyRequests, (await a.GetAsync("/v1/public/tenant-config")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await a.GetAsync("/v1/public/tenant-config")).StatusCode);
        Assert.NotEqual(HttpStatusCode.TooManyRequests, (await Client(f, ip: "203.0.113.11").GetAsync("/v1/public/tenant-config")).StatusCode);
    }

    [Fact]
    public async Task Accettazione_degli_inviti_ha_un_limite_stretto()
    {
        using var f = Limited();
        var someone = Client(f, Guid.NewGuid());
        var codes = new List<HttpStatusCode>();
        for (var i = 0; i < 3; i++) codes.Add((await someone.PostAsJsonAsync("/v1/invitations/accept", new { token = $"tentativo-{i}" })).StatusCode);
        Assert.Equal([HttpStatusCode.NotFound, HttpStatusCode.NotFound, HttpStatusCode.TooManyRequests], codes);
    }
}
