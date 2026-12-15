using Dapper;
using Oasi.Api.Infrastructure;
using Oasi.Api.Security;

namespace Oasi.Api.Features;

/// <summary>
/// Termini di servizio e informativa privacy di NekoAir: versione in vigore e accettazione dell'utente.
/// Le versioni si cambiano dalla configurazione (Legal:TermsVersion, Legal:PrivacyVersion): l'app chiede di
/// nuovo l'accettazione a chi non ha accettato quella in vigore.
/// </summary>
public static class LegalEndpoints
{
    public sealed record AcceptInput(string TermsVersion, string PrivacyVersion);

    private static (string Terms, string Privacy) Current(IConfiguration config) =>
        (config["Legal:TermsVersion"] is { Length: > 0 } t ? t : "2026-12-15",
         config["Legal:PrivacyVersion"] is { Length: > 0 } p ? p : "2026-12-15");

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/v1/legal").RequireAuthorization();

        g.MapGet("/status", async (HttpContext ctx, Db db, IConfiguration config) =>
        {
            var userId = ctx.RequireUserId();
            var (terms, privacy) = Current(config);
            var accepted = (await db.Platform((c, tx) => c.QueryAsync<(string Document, string Version)>(
                "select document, version from platform.legal_acceptances where user_id = @userId", new { userId }, tx))).ToList();
            return Results.Ok(new
            {
                terms = new { version = terms, accepted = accepted.Contains(("terms", terms)) },
                privacy = new { version = privacy, accepted = accepted.Contains(("privacy", privacy)) },
            });
        });

        g.MapPost("/accept", async (HttpContext ctx, Db db, IConfiguration config, AcceptInput input) =>
        {
            var userId = ctx.RequireUserId();
            var (terms, privacy) = Current(config);
            // Si accetta solo la versione in vigore: un'app ferma a un testo vecchio deve prima mostrare quello nuovo
            if (input.TermsVersion != terms || input.PrivacyVersion != privacy)
                throw ApiException.Conflict("legal_outdated", "I testi sono stati aggiornati: ricarica la pagina e leggi la versione in vigore.");
            var agent = ctx.Request.Headers.UserAgent.ToString();
            await db.Platform((c, tx) => c.ExecuteAsync(@"
                insert into platform.legal_acceptances (user_id, document, version, user_agent)
                values (@userId, 'terms', @terms, @agent), (@userId, 'privacy', @privacy, @agent)
                on conflict do nothing", new { userId, terms, privacy, agent = agent.Length > 400 ? agent[..400] : agent }, tx));
            return Results.NoContent();
        });
    }
}
