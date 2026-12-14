using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace Oasi.Api.Infrastructure;

/// <summary>
/// Limiti di frequenza delle richieste (sicurezza, SEC-05): proteggono il database (poche connessioni),
/// i costi e gli endpoint sensibili dai tentativi automatici.
///   - utente autenticato: RateLimits:UserPerMinute (predefinito 600) per utente;
///   - senza accesso: RateLimits:AnonymousPerMinute (predefinito 120) per indirizzo IP;
///   - inviti (creazione e accettazione): RateLimits:SensitivePer10Minutes (predefinito 20) per utente o IP.
/// Oltre il limite: 429 con Retry-After. /health non è limitato (controllo di salute di Railway).
/// </summary>
public static class RateLimits
{
    public const string Sensitive = "sensitive";

    public static IServiceCollection AddApiRateLimits(this IServiceCollection services)
    {
        services.AddRateLimiter(_ => { });
        // Configurazione letta quando il servizio viene creato (non all'avvio del programma): vale anche quella dei test
        services.AddOptions<RateLimiterOptions>().Configure<IConfiguration>((o, config) =>
        {
            int Read(string key, int fallback) => int.TryParse(config[$"RateLimits:{key}"], out var v) && v > 0 ? v : fallback;
            var perUser = Read("UserPerMinute", 600);
            var perIp = Read("AnonymousPerMinute", 120);
            var sensitive = Read("SensitivePer10Minutes", 20);

            o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            o.OnRejected = async (ctx, ct) =>
            {
                var seconds = ctx.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retry) ? (int)Math.Ceiling(retry.TotalSeconds) : 60;
                ctx.HttpContext.Response.Headers.RetryAfter = seconds.ToString();
                await ctx.HttpContext.Response.WriteAsJsonAsync(new { type = "too_many_requests", title = "Troppe richieste: riprova tra poco.", status = 429 },
                    options: null, contentType: "application/problem+json", cancellationToken: ct);
            };
            o.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(ctx =>
            {
                if (ctx.Request.Path.StartsWithSegments("/health") || HttpMethods.IsOptions(ctx.Request.Method))
                    return RateLimitPartition.GetNoLimiter("health");
                var user = UserKey(ctx);
                return user is not null
                    ? RateLimitPartition.GetSlidingWindowLimiter($"u:{user}", _ => Window(perUser, TimeSpan.FromMinutes(1)))
                    : RateLimitPartition.GetSlidingWindowLimiter($"ip:{ClientIp(ctx)}", _ => Window(perIp, TimeSpan.FromMinutes(1)));
            });
            o.AddPolicy(Sensitive, ctx => RateLimitPartition.GetFixedWindowLimiter(
                $"s:{UserKey(ctx) ?? ClientIp(ctx)}",
                _ => new FixedWindowRateLimiterOptions { PermitLimit = sensitive, Window = TimeSpan.FromMinutes(10), QueueLimit = 0 }));
        });
        return services;
    }

    private static SlidingWindowRateLimiterOptions Window(int permits, TimeSpan window) =>
        new() { PermitLimit = permits, Window = window, SegmentsPerWindow = 6, QueueLimit = 0 };

    private static string? UserKey(HttpContext ctx) =>
        ctx.User.Identity?.IsAuthenticated == true ? ctx.User.FindFirst("sub")?.Value : null;

    /// <summary>
    /// IP del client: dietro Cloudflare CF-Connecting-IP, altrimenti il primo X-Forwarded-For (proxy di Railway),
    /// altrimenti la connessione. Le intestazioni si possono falsificare chiamando direttamente il dominio di Railway:
    /// in produzione l'API va raggiunta solo tramite Cloudflare.
    /// </summary>
    public static string ClientIp(HttpContext ctx)
    {
        var cf = ctx.Request.Headers["CF-Connecting-IP"].ToString();
        if (cf.Length > 0) return cf;
        var fwd = ctx.Request.Headers["X-Forwarded-For"].ToString();
        if (fwd.Length > 0) return fwd.Split(',')[0].Trim();
        return ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }
}
