using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using Oasi.Api.Features;
using Oasi.Api.Features.Platform;
using Oasi.Api.Infrastructure;
using Oasi.Api.Notifications;
using Oasi.Api.Tenancy;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

// ── Database: un'unica connessione condivisa, ruolo oasi_api senza BYPASSRLS ──
// La password può stare in una variabile a parte (Database__Password): così non va scritta
// dentro la stringa di connessione, dove caratteri come ; o ' la spezzerebbero.
builder.Services.AddSingleton(sp => NpgsqlDataSource.Create(DbConnection.Build(sp.GetRequiredService<IConfiguration>())));
builder.Services.AddSingleton<Db>();
builder.Services.AddMemoryCache();
builder.Services.AddHttpClient<IEmailSender, ResendEmailSender>();
builder.Services.AddSingleton<DomainAllowList>();
// File: Supabase Storage in produzione, disco locale in sviluppo e test
if (!string.IsNullOrEmpty(config["Storage:SupabaseUrl"])) builder.Services.AddHttpClient<IFileStorage, SupabaseFileStorage>();
else builder.Services.AddSingleton<IFileStorage, LocalFileStorage>();

// ── Autenticazione: token emessi da Supabase Auth ──
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
{
    var supabaseUrl = config["Auth:SupabaseUrl"]?.TrimEnd('/');
    var secret = config["Auth:JwtSecret"];
    options.MapInboundClaims = false;
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = supabaseUrl is not null,
        ValidIssuer = supabaseUrl is null ? null : $"{supabaseUrl}/auth/v1",
        ValidateAudience = true,
        ValidAudience = config["Auth:Audience"] ?? "authenticated",
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromSeconds(30),
        NameClaimType = "sub",
    };
    if (!string.IsNullOrEmpty(secret))
    {
        // Chiave simmetrica (legacy JWT secret di Supabase, usata anche nei test)
        options.TokenValidationParameters.IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secret));
    }
    else if (supabaseUrl is not null)
    {
        // Chiavi asimmetriche pubblicate da Supabase (JWKS)
        options.Authority = $"{supabaseUrl}/auth/v1";
        options.MetadataAddress = $"{supabaseUrl}/auth/v1/.well-known/openid-configuration";
    }
    else throw new InvalidOperationException("Configura Auth:SupabaseUrl oppure Auth:JwtSecret.");
});
builder.Services.AddAuthorization();
builder.Services.AddHostedService<Oasi.Api.Jobs.MaintenanceWorker>();

// ── CORS: solo domini registrati delle palestre (+ origini di sviluppo) ──
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p
    .SetIsOriginAllowed(origin => DomainAllowList.Instance?.IsAllowed(origin) ?? false)
    .AllowAnyHeader().AllowAnyMethod().WithExposedHeaders("Location")));

builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase);

var app = builder.Build();
app.Services.GetRequiredService<DomainAllowList>();

app.UseApiErrors();
app.UseCors();
app.UseMiddleware<TenantResolutionMiddleware>();
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
// Diagnostica del collegamento al database (nessun dato, solo l'esito e il tipo di errore)
app.MapGet("/health/db", async (NpgsqlDataSource ds) =>
{
    try
    {
        await using var conn = await ds.OpenConnectionAsync();
        await using var cmd = new NpgsqlCommand("select count(*) from platform.tenants", conn);
        return Results.Ok(new { database = "ok", tenants = await cmd.ExecuteScalarAsync() });
    }
    catch (Exception e)
    {
        return Results.Json(new { database = "errore", detail = DbProbe.Describe(e) }, statusCode: 503);
    }
});
PublicConfigEndpoints.Map(app);
MeEndpoints.Map(app);
ClassEndpoints.Map(app);
CalendarEndpoints.Map(app);
EnrollmentEndpoints.Map(app);
MakeupEndpoints.Map(app);
FigureEndpoints.Map(app);
EventEndpoints.Map(app);
InvitationEndpoints.Map(app);
PlatformEndpoints.Map(app);
DisciplineEndpoints.Map(app);
ClosureEndpoints.Map(app);
DocumentEndpoints.Map(app);
NotificationEndpoints.Map(app);
SettingsEndpoints.Map(app);
MemberEndpoints.Map(app);
PlanEndpoints.Map(app);
BookingEndpoints.Map(app);
RoomEndpoints.Map(app);

// All'avvio scrive nei log se il database risponde: su Railway si legge in Deploy Logs
_ = Task.Run(async () =>
{
    var log = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Avvio");
    try
    {
        await using var conn = await app.Services.GetRequiredService<NpgsqlDataSource>().OpenConnectionAsync();
        log.LogInformation("Database raggiunto ({Host}, utente {User}).", conn.Host, conn.UserName);
    }
    catch (Exception e) { log.LogError("Database NON raggiunto: {Detail}", DbProbe.Describe(e)); }
});

app.Run();

public partial class Program;

static class DbProbe
{
    /// <summary>Messaggio leggibile, senza la password</summary>
    public static string Describe(Exception e) => e switch
    {
        PostgresException pg => $"{pg.SqlState}: {pg.MessageText}",
        _ => $"{e.GetType().Name}: {e.Message}" + (e.InnerException is { } i ? $" → {i.GetType().Name}: {i.Message}" : ""),
    };
}

static class DbConnection
{
    public static string Build(IConfiguration config)
    {
        var cs = config.GetConnectionString("Oasi");
        if (string.IsNullOrWhiteSpace(cs)) throw new InvalidOperationException("Configura ConnectionStrings:Oasi (variabile ConnectionStrings__Oasi).");
        NpgsqlConnectionStringBuilder b;
        try { b = new NpgsqlConnectionStringBuilder(cs); }
        catch (ArgumentException)
        {
            // Il messaggio originale può contenere pezzi della password: non lo riportiamo
            throw new InvalidOperationException(
                "ConnectionStrings__Oasi non è valida. Se la password contiene ; o ' toglila dalla stringa e mettila nella variabile Database__Password.");
        }
        if (config["Database:Password"] is { Length: > 0 } password) b.Password = password;
        return b.ConnectionString;
    }
}
