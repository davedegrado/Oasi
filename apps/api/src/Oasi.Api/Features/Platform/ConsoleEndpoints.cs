using System.Text.Json;
using System.Text.RegularExpressions;
using Dapper;
using Oasi.Api.Infrastructure;
using Oasi.Api.Notifications;
using Oasi.Api.Security;

namespace Oasi.Api.Features.Platform;

/// <summary>
/// Console di NekoAir (staff della piattaforma): configurazione di base delle palestre, amministratori,
/// pulizia dei dati dimostrativi. Non mostra i dati degli iscritti: per quelli serve un accesso di
/// assistenza approvato dalla palestra. Gli amministratori sono l'eccezione: nome ed email di chi
/// gestisce la palestra servono a darle l'accesso.
/// </summary>
public static partial class ConsoleEndpoints
{
    public sealed record ProfileInput(string DisplayName, string LegalName, string AppName, string ShortName,
        Dictionary<string, string>? Colors, Dictionary<string, string?>? Contacts, bool? ListedInApp);
    public sealed record AdminInput(string Email, string FirstName, string LastName);
    public sealed record ClearDemoInput(string ConfirmSlug);

    [GeneratedRegex("^#[0-9a-fA-F]{6}$")] private static partial Regex Hex();
    [GeneratedRegex("^[a-zA-Z]{1,32}$")] private static partial Regex Key();
    private static readonly string[] ContactKeys = ["email", "phone", "address", "website", "legalForm", "affiliation", "instagram", "facebook"];

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/v1/platform").RequireAuthorization();

        // Chi sono nello staff (la console si apre solo a chi risponde 200)
        g.MapGet("/me", (HttpContext ctx) =>
        {
            var s = ctx.Staff();
            return Results.Ok(new { s.UserId, s.Role, permissions = s.Role == "owner" ? ["tenants.read", "tenants.write", "modules.write", "domains", "support"] : s.Permissions });
        }).RequireStaff("");

        g.MapGet("/tenants/{id:guid}", async (Db db, Guid id) =>
        {
            var tenant = await db.Platform(async (c, tx) =>
            {
                var t = await c.QuerySingleOrDefaultAsync<(Guid Id, string Slug, string DisplayName, string LegalName, string Status, bool IsDemo, bool ListedInApp)?>(
                    "select id, slug, display_name, legal_name, status, is_demo, listed_in_app from platform.tenants where id = @id", new { id }, tx);
                if (t is null) return null;
                var b = await c.QuerySingleOrDefaultAsync<(string AppName, string ShortName, string? LogoPath, string Colors, string Contacts)?>(
                    "select app_name, short_name, logo_path, colors::text, contacts::text from platform.branding where tenant_id = @id", new { id }, tx);
                var domains = await c.QueryAsync<(string Hostname, string Kind, bool IsPrimary)>(
                    "select hostname, kind, is_primary from platform.domains where tenant_id = @id order by is_primary desc, hostname", new { id }, tx);
                var modules = await c.QueryAsync<(string Key, string Name, string Description, bool IsCore, bool Enabled)>(@"
                    select m.key, m.name, m.description, m.is_core, coalesce(tm.enabled, false) as enabled
                    from platform.modules m left join platform.tenant_modules tm on tm.module_key = m.key and tm.tenant_id = @id
                    order by m.is_core desc, m.name", new { id }, tx);
                var usage = await c.QuerySingleOrDefaultAsync<(long Members, long ActiveMemberships, long Classes, long LessonsLast30d)?>(
                    "select members, active_memberships, classes, lessons_last_30d from platform.tenant_usage() where tenant_id = @id", new { id }, tx);
                return new
                {
                    t.Value.Id, t.Value.Slug, t.Value.DisplayName, t.Value.LegalName, t.Value.Status, t.Value.IsDemo, t.Value.ListedInApp,
                    branding = b is { } br
                        ? new { br.AppName, br.ShortName, br.LogoPath, colors = JsonDocument.Parse(br.Colors).RootElement, contacts = JsonDocument.Parse(br.Contacts).RootElement }
                        : null,
                    domains = domains.Select(d => new { d.Hostname, d.Kind, d.IsPrimary }),
                    modules = modules.Select(m => new { m.Key, m.Name, m.Description, m.IsCore, m.Enabled }),
                    usage = usage is { } u ? new { u.Members, u.ActiveMemberships, u.Classes, u.LessonsLast30d } : null,
                };
            });
            if (tenant is null) return Results.NotFound();
            var (admins, demo) = await db.InTenant(id, null, async (c, tx) =>
            {
                var list = await c.QueryAsync<(Guid MemberId, string FirstName, string LastName, string? Email, string Status, DateTime? Until)>(@"
                    select m.id as member_id, m.first_name, m.last_name, m.email, ms.status, null::timestamp as until
                    from app.memberships ms join app.members m on m.id = ms.member_id
                    where 'admin' = any(ms.roles)
                    union all
                    select m.id, m.first_name, m.last_name, i.email, 'invited', i.expires_at::timestamp
                    from app.invitations i join app.members m on m.id = i.member_id
                    where 'admin' = any(i.roles) and i.accepted_at is null and i.expires_at > now()
                    order by 2, 3", transaction: tx);
                var counts = await c.QuerySingleAsync<(long Members, long Events, long Announcements)>(@"
                    select (select count(*) from app.members where is_demo), (select count(*) from app.events where is_demo),
                           (select count(*) from app.announcements where is_demo)", transaction: tx);
                return (list, counts);
            });
            return Results.Ok(new
            {
                tenant,
                admins = admins.Select(a => new { a.MemberId, a.FirstName, a.LastName, a.Email, a.Status, invitedUntil = a.Until }),
                demoData = new { members = demo.Members, events = demo.Events, announcements = demo.Announcements },
            });
        }).RequireStaff("tenants.read");

        // Configurazione di base: nomi, marchio (nome dell'app, colori), contatti, presenza nell'elenco di NekoAir
        g.MapPut("/tenants/{id:guid}/profile", async (HttpContext ctx, Db db, Guid id, ProfileInput input) =>
        {
            if (string.IsNullOrWhiteSpace(input.DisplayName) || string.IsNullOrWhiteSpace(input.LegalName) || string.IsNullOrWhiteSpace(input.AppName))
                throw ApiException.Invalid("Nome, ragione sociale e nome dell'app sono obbligatori.");
            if (string.IsNullOrWhiteSpace(input.ShortName) || input.ShortName.Trim().Length > 12) throw ApiException.Invalid("Nome breve obbligatorio (massimo 12 caratteri).");
            var colors = input.Colors ?? [];
            if (colors.Any(kv => !Key().IsMatch(kv.Key) || !Hex().IsMatch(kv.Value))) throw ApiException.Invalid("Colori non validi: usa il formato #RRGGBB.");
            var contacts = input.Contacts ?? [];
            if (contacts.Keys.Except(ContactKeys).Any() || contacts.Values.Any(v => v is { Length: > 300 })) throw ApiException.Invalid("Contatti non validi.");
            var staff = ctx.Staff();
            var n = await db.Platform(async (c, tx) =>
            {
                var count = await c.ExecuteAsync(@"update platform.tenants set display_name = @dn, legal_name = @ln, listed_in_app = coalesce(@ListedInApp, listed_in_app), updated_at = now()
                    where id = @id", new { id, dn = input.DisplayName.Trim(), ln = input.LegalName.Trim(), input.ListedInApp }, tx);
                if (count == 0) return 0;
                var cleanContacts = contacts.Where(kv => !string.IsNullOrWhiteSpace(kv.Value)).ToDictionary(kv => kv.Key, kv => kv.Value!.Trim());
                await c.ExecuteAsync(@"
                    insert into platform.branding (tenant_id, app_name, short_name, colors, contacts) values (@id, @an, @sn, @colors::jsonb, @contacts::jsonb)
                    on conflict (tenant_id) do update set app_name = excluded.app_name, short_name = excluded.short_name,
                        colors = platform.branding.colors || excluded.colors,
                        contacts = (platform.branding.contacts - @keys) || excluded.contacts, updated_at = now()",
                    new { id, an = input.AppName.Trim(), sn = input.ShortName.Trim(), colors = JsonSerializer.Serialize(colors), contacts = JsonSerializer.Serialize(cleanContacts), keys = ContactKeys }, tx);
                await Audit.Log(c, tx, staff.UserId, id, "tenant.profile", input.DisplayName, new { input.AppName, input.ShortName, colors = colors.Keys, contacts = contacts.Keys });
                return count;
            });
            return n == 0 ? Results.NotFound() : Results.NoContent();
        }).RequireStaff("tenants.write");

        // Amministratori: invito (il link torna alla console, da mandare anche a mano) e revoca
        g.MapPost("/tenants/{id:guid}/admins", async (HttpContext ctx, Db db, IEmailSender email, Guid id, AdminInput input) =>
        {
            var staff = ctx.Staff();
            var (token, host, gym) = await db.InTenant(id, staff.UserId, async (c, tx) =>
            {
                var name = await c.ExecuteScalarAsync<string>("select display_name from platform.tenants where id = @id", new { id }, tx) ?? throw ApiException.NotFound("Palestra");
                var (t, h) = await InvitationEndpoints.Create(c, tx, staff.UserId, new(input.Email, input.FirstName, input.LastName, [Roles.Admin]));
                await Audit.Log(c, tx, staff.UserId, id, "tenant.admin.invite", input.Email.Trim().ToLowerInvariant());
                return (t, h, name);
            });
            var link = InvitationEndpoints.Link(host, token);
            await email.SendAsync(input.Email.Trim().ToLowerInvariant(), $"Amministrazione di {gym} su NekoAir",
                $"<p>Ciao {System.Net.WebUtility.HtmlEncode(input.FirstName)},</p><p>sei stata invitata ad amministrare {System.Net.WebUtility.HtmlEncode(gym)} su NekoAir.</p><p><a href=\"{link}\">Accetta l'invito</a> (valido 72 ore)</p>");
            return Results.Created($"/v1/platform/tenants/{id}/admins", new { link });
        }).RequireStaff("tenants.write").RequireRateLimiting(RateLimits.Sensitive);

        g.MapDelete("/tenants/{id:guid}/admins/{memberId:guid}", async (HttpContext ctx, Db db, Guid id, Guid memberId) =>
        {
            var staff = ctx.Staff();
            var changed = await db.InTenant(id, staff.UserId, async (c, tx) =>
            {
                // Inviti ancora aperti: tolto il ruolo; se era l'unico, l'invito non vale più
                var invites = await c.ExecuteAsync(@"
                    update app.invitations set roles = array_remove(roles, 'admin') where member_id = @memberId and accepted_at is null and 'admin' = any(roles) and cardinality(roles) > 1;
                    delete from app.invitations where member_id = @memberId and accepted_at is null and roles = array['admin']", new { memberId }, tx);
                // Accesso: tolto il ruolo; se era l'unico, l'accesso alla palestra è revocato
                var members = await c.ExecuteAsync(@"
                    update app.memberships set roles = array_remove(roles, 'admin') where member_id = @memberId and 'admin' = any(roles) and cardinality(roles) > 1;
                    update app.memberships set status = 'revoked' where member_id = @memberId and roles = array['admin'] and status <> 'revoked'", new { memberId }, tx);
                if (invites + members > 0) await Audit.Log(c, tx, staff.UserId, id, "tenant.admin.revoke", memberId.ToString());
                return invites + members;
            });
            return changed == 0 ? Results.NotFound() : Results.NoContent();
        }).RequireStaff("tenants.write");

        // Dati dimostrativi: persone (con presenze, iscrizioni, progressi, documenti), eventi e avvisi di prova.
        // Restano configurazione, classi, piani, figure e tipologie di documenti.
        g.MapPost("/tenants/{id:guid}/demo-data/clear", async (HttpContext ctx, Db db, Guid id, ClearDemoInput input) =>
        {
            var staff = ctx.Staff();
            var result = await db.InTenant(id, staff.UserId, async (c, tx) =>
            {
                var slug = await c.ExecuteScalarAsync<string>("select slug from platform.tenants where id = @id", new { id }, tx) ?? throw ApiException.NotFound("Palestra");
                if (!string.Equals(slug, input.ConfirmSlug?.Trim(), StringComparison.Ordinal)) throw ApiException.Invalid("Per confermare scrivi l'identificativo della palestra.");
                await c.ExecuteAsync("delete from app.feedback where author_member_id in (select id from app.members where is_demo)", transaction: tx);
                var events = await c.ExecuteAsync("delete from app.events where is_demo", transaction: tx);
                var announcements = await c.ExecuteAsync("delete from app.announcements where is_demo", transaction: tx);
                var members = await c.ExecuteAsync("delete from app.members where is_demo", transaction: tx);
                await c.ExecuteAsync("update platform.tenants set is_demo = false, updated_at = now() where id = @id", new { id }, tx);
                await Audit.Log(c, tx, staff.UserId, id, "tenant.demo.clear", slug, new { members, events, announcements });
                return new { members, events, announcements };
            });
            return Results.Ok(result);
        }).RequireStaff("tenants.write");
    }
}
