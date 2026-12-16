using System.Security.Cryptography;
using System.Text;
using Dapper;
using Oasi.Api.Infrastructure;
using Oasi.Api.Notifications;
using Oasi.Api.Security;
using Oasi.Api.Tenancy;

namespace Oasi.Api.Features;

/// <summary>
/// Inviti: l'amministratore della palestra (o lo staff della piattaforma) invita una persona per email. Se la persona ha già
/// un account (anche in un'altra palestra) lo stesso account viene collegato:
/// nessuna identità duplicata.
/// </summary>
public static class InvitationEndpoints
{
    public sealed record InviteInput(string Email, string FirstName, string LastName, string[] Roles);
    public sealed record AcceptInput(string Token);
    public sealed record RegisterInput(string Token, string Password);

    /// <summary>
    /// Email dell'account dal token di Supabase Auth, solo se verificata: claim "email" e, quando presente,
    /// "email_verified" (al primo livello o in "user_metadata") non falso.
    /// </summary>
    internal static string? AccountEmail(HttpContext ctx)
    {
        var email = ctx.User.FindFirst("email")?.Value?.Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(email)) return null;
        if (ctx.User.FindFirst("email_verified")?.Value is { } v && !string.Equals(v, "true", StringComparison.OrdinalIgnoreCase)) return null;
        if (ctx.User.FindFirst("user_metadata")?.Value is { Length: > 0 } meta)
        {
            try
            {
                using var doc = System.Text.Json.JsonDocument.Parse(meta);
                if (doc.RootElement.TryGetProperty("email_verified", out var ev) && ev.ValueKind == System.Text.Json.JsonValueKind.False) return null;
            }
            catch (System.Text.Json.JsonException) { /* metadati non leggibili: conta il claim principale */ }
        }
        return email;
    }

    public static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();

    private sealed record PendingInvitation(Guid TenantId, Guid InvitationId, string Email);

    /// <summary>Link dell'invito: pagina /invito sul dominio principale della palestra</summary>
    public static string Link(string host, string token) => $"https://{host}/invito?token={token}";

    /// <summary>
    /// Crea l'invito nel tenant corrente (transazione con app.tenant_id impostato). Se la palestra ha già
    /// una persona con quell'email la riusa (es. un'insegnante che diventa anche amministratrice).
    /// Restituisce il token in chiaro (va solo nel link) e il dominio principale della palestra.
    /// </summary>
    public static async Task<(string Token, string Host)> Create(System.Data.IDbConnection c, System.Data.IDbTransaction tx, Guid? invitedBy, InviteInput input)
    {
        var address = input.Email.Trim().ToLowerInvariant();
        if (!System.Text.RegularExpressions.Regex.IsMatch(address, @"^[^@\s]+@[^@\s]+\.[^@\s]+$")) throw ApiException.Invalid("Email non valida.");
        if (string.IsNullOrWhiteSpace(input.FirstName) || string.IsNullOrWhiteSpace(input.LastName)) throw ApiException.Invalid("Nome e cognome obbligatori.");
        if (input.Roles is not { Length: > 0 } || input.Roles.Except([Roles.Admin, Roles.Teacher, Roles.Student, Roles.Guardian]).Any())
            throw ApiException.Invalid("Ruoli non validi.");
        var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).Replace('+', '-').Replace('/', '_').TrimEnd('=');
        var memberId = await c.ExecuteScalarAsync<Guid?>(
            "select id from app.members where lower(email) = @address order by (user_id is not null) desc, created_at limit 1", new { address }, tx)
            ?? await c.ExecuteScalarAsync<Guid>(@"
                insert into app.members (tenant_id, first_name, last_name, email) values (app.current_tenant(), @FirstName, @LastName, @address) returning id",
                new { FirstName = input.FirstName.Trim(), LastName = input.LastName.Trim(), address }, tx);
        await c.ExecuteAsync(@"insert into app.invitations (tenant_id, email, member_id, roles, token_hash, invited_by, expires_at)
            values (app.current_tenant(), @address, @memberId, @Roles, @hash, @invitedBy, now() + interval '72 hours')",
            new { address, memberId, input.Roles, hash = Hash(token), invitedBy }, tx);
        var host = await c.ExecuteScalarAsync<string>("select hostname from platform.domains where tenant_id = app.current_tenant() order by is_primary desc limit 1", transaction: tx)
            ?? throw ApiException.Conflict("no_domain", "La palestra non ha un dominio: aggiungine uno prima di invitare.");
        return (token, host);
    }

    private static async Task<PendingInvitation> Find(Db db, string token)
    {
        var hash = Hash(token ?? "");
        var found = await db.Platform((c, tx) => c.QuerySingleOrDefaultAsync<(Guid TenantId, Guid InvitationId)?>(
            "select tenant_id, invitation_id from platform.find_invitation(@hash)", new { hash }, tx))
            ?? throw ApiException.NotFound("Invito valido");
        var email = await db.InTenant(found.TenantId, null, (c, tx) => c.ExecuteScalarAsync<string>(
            "select email from app.invitations where id = @id", new { id = found.InvitationId }, tx));
        return new(found.TenantId, found.InvitationId, email!.Trim().ToLowerInvariant());
    }

    /// <summary>Collega l'account alla palestra con i ruoli dell'invito e chiude l'invito</summary>
    private static Task Link(Db db, PendingInvitation inv, Guid userId) =>
        db.InTenant(inv.TenantId, userId, async (c, tx) =>
        {
            var row = await c.QuerySingleAsync<MembershipRow>(
                "select member_id, roles from app.invitations where id = @id and accepted_at is null for update", new { id = inv.InvitationId }, tx);
            var existing = await c.QuerySingleOrDefaultAsync<MembershipRow>(
                "select tenant_id, member_id, roles from app.memberships where user_id = @userId and tenant_id = app.current_tenant()", new { userId }, tx);
            if (existing is not null)
            {
                await c.ExecuteAsync("update app.memberships set roles = (select array_agg(distinct r) from unnest(roles || @add) r), status = 'active' where user_id = @userId",
                    new { userId, add = row.Roles }, tx);
            }
            else
            {
                await c.ExecuteAsync("update app.members set user_id = @userId where id = @MemberId and user_id is null", new { userId, row.MemberId }, tx);
                await c.ExecuteAsync("insert into app.memberships (tenant_id, user_id, member_id, roles) values (app.current_tenant(), @userId, @MemberId, @Roles)",
                    new { userId, row.MemberId, row.Roles }, tx);
            }
            await c.ExecuteAsync("update app.invitations set accepted_at = now(), accepted_by = @userId where id = @id", new { userId, id = inv.InvitationId }, tx);
            await Audit.Log(c, tx, userId, inv.TenantId, "invitation.accept", inv.InvitationId.ToString());
        });

    public static void Map(WebApplication app)
    {
        app.MapPost("/v1/invitations", async (HttpContext ctx, Db db, IEmailSender email, InviteInput input) =>
        {
            var m = ctx.Member();
            var (token, host) = await db.InTenant(m.TenantId, m.UserId, (c, tx) => Create(c, tx, m.UserId, input));
            var link = Link(host, token);
            await email.SendAsync(input.Email.Trim().ToLowerInvariant(), "Il tuo invito",
                $"<p>Ciao {System.Net.WebUtility.HtmlEncode(input.FirstName)},</p><p>sei stata invitata a entrare nell'app della palestra.</p><p><a href=\"{link}\">Accetta l'invito</a></p>");
            // Il link torna a chi invita: può mandarlo anche a mano (messaggio, WhatsApp) se l'email non arriva
            return Results.Created("/v1/invitations", new { sent = true, link, devLink = link });
        }).RequireAuthorization().RequireMember(Roles.Admin).RequireRateLimiting(RateLimits.Sensitive);

        // Pagina dell'invito: a chi è rivolto e di quale palestra (solo con il token, che è il segreto)
        app.MapGet("/v1/invitations/preview", async (Db db, string token) =>
        {
            var inv = await Find(db, token);
            var info = await db.InTenant(inv.TenantId, null, (c, tx) => c.QuerySingleAsync<(string FirstName, string[] Roles, string Gym)>(@"
                select m.first_name, i.roles, t.display_name as gym
                from app.invitations i join app.members m on m.id = i.member_id join platform.tenants t on t.id = i.tenant_id
                where i.id = @id", new { id = inv.InvitationId }, tx));
            return Results.Ok(new { email = inv.Email, firstName = info.FirstName, roles = info.Roles, gym = info.Gym });
        }).RequireRateLimiting(RateLimits.Sensitive);

        // Primo accesso da invito: crea l'account con l'email dell'invito e la password scelta, poi lo collega
        app.MapPost("/v1/invitations/register", async (Db db, IAuthAdmin auth, RegisterInput input) =>
        {
            if (string.IsNullOrEmpty(input.Password) || input.Password.Length < 8) throw ApiException.Invalid("La password deve avere almeno 8 caratteri.");
            var inv = await Find(db, input.Token);
            var result = await auth.CreateUser(inv.Email, input.Password);
            switch (result.Outcome)
            {
                case AccountOutcome.Exists:
                    throw ApiException.Conflict("account_exists", "Hai già un account con questa email: entra con la tua password per accettare l'invito.");
                case AccountOutcome.WeakPassword:
                    throw ApiException.Invalid(result.Message!);
                case AccountOutcome.Unavailable:
                    throw new ApiException(503, "unavailable", "Non riusciamo a creare l'account in questo momento. Riprova tra poco.");
            }
            await Link(db, inv, result.UserId!.Value);
            return Results.Ok(new { email = inv.Email });
        }).RequireRateLimiting(RateLimits.Sensitive);

        // Accettazione con un account esistente (anche di un'altra palestra): stesso indirizzo email dell'invito
        app.MapPost("/v1/invitations/accept", async (HttpContext ctx, Db db, AcceptInput input) =>
        {
            var userId = ctx.RequireUserId();
            var inv = await Find(db, input.Token);
            // L'invito vale solo per l'account con l'email a cui è stato mandato (email verificata da Supabase Auth):
            // il link da solo non basta, altrimenti chi lo riceve inoltrato o lo intercetta entra con un account qualsiasi.
            var accountEmail = AccountEmail(ctx);
            if (accountEmail is null || !string.Equals(accountEmail, inv.Email, StringComparison.Ordinal))
            {
                await db.InTenant(inv.TenantId, userId, (c, tx) => Audit.Log(c, tx, userId, inv.TenantId, "invitation.email_mismatch", inv.InvitationId.ToString()));
                throw ApiException.Forbidden("Questo invito è stato mandato a un altro indirizzo email: entra con l'account di quell'indirizzo.");
            }
            await Link(db, inv, userId);
            return Results.Ok(new { tenantId = inv.TenantId });
        }).RequireAuthorization().RequireRateLimiting(RateLimits.Sensitive);

        // Revoca dell'accesso alla palestra (senza toccare le altre palestre dell'utente)
        app.MapPost("/v1/memberships/{userId:guid}/revoke", async (HttpContext ctx, Db db, Guid userId) =>
        {
            var m = ctx.Member();
            if (userId == m.UserId) throw ApiException.Conflict("self_revoke", "Non puoi revocare il tuo stesso accesso.");
            var n = await db.InTenant(m.TenantId, m.UserId, async (c, tx) =>
            {
                var count = await c.ExecuteAsync("update app.memberships set status = 'revoked' where user_id = @userId and tenant_id = app.current_tenant()", new { userId }, tx);
                await Audit.Log(c, tx, m.UserId, m.TenantId, "membership.revoke", userId.ToString());
                return count;
            });
            return n == 0 ? Results.NotFound() : Results.NoContent();
        }).RequireAuthorization().RequireMember(Roles.Admin);
    }
}
