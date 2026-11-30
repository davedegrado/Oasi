using Dapper;
using Oasi.Api.Infrastructure;
using Oasi.Api.Security;

namespace Oasi.Api.Features;

public static class NotificationEndpoints
{
    public sealed record NotificationDto(Guid Id, string Category, string Title, string Body, string? Link, DateTime CreatedAt, bool Read, string DeliveryStatus);
    public sealed record PreferencesInput(string[] MutedCategories);
    public sealed record ReadInput(Guid[] Ids);
    public sealed record DeviceInput(string Platform, string Token);

    public static void Map(WebApplication app)
    {
        var g = app.MapGroup("/v1/notifications").RequireAuthorization().RequireMember();

        g.MapGet("/", async (HttpContext ctx, Db db) =>
        {
            var m = ctx.Member();
            return await db.InTenant(m.TenantId, m.UserId, (c, tx) => c.QueryAsync<NotificationDto>(@"
                select n.id, n.category, n.title, n.body, n.link, n.created_at, bool_or(d.status = 'read') as read, min(d.status) as delivery_status
                from app.notifications n join app.notification_deliveries d on d.notification_id = n.id
                where d.user_id = @user group by n.tenant_id, n.id order by n.created_at desc limit 100", new { user = m.UserId }, tx));
        });

        g.MapPost("/read", async (HttpContext ctx, Db db, ReadInput input) =>
        {
            var m = ctx.Member();
            await db.InTenant(m.TenantId, m.UserId, (c, tx) => c.ExecuteAsync(
                "update app.notification_deliveries set status = 'read', read_at = now() where user_id = @user and notification_id = any(@ids)",
                new { user = m.UserId, ids = input.Ids }, tx));
            return Results.NoContent();
        });

        // App native: il telefono registra il proprio token per le notifiche push (APNs/FCM).
        // L'invio delle push richiede le credenziali di Apple e Google sul server.
        g.MapPost("/devices", async (HttpContext ctx, Db db, DeviceInput input) =>
        {
            if (input.Platform is not ("ios" or "android")) throw ApiException.Invalid("Piattaforma non valida.");
            if (string.IsNullOrWhiteSpace(input.Token) || input.Token.Length > 4096) throw ApiException.Invalid("Token non valido.");
            var m = ctx.Member();
            var appId = ctx.Request.Headers["X-Oasi-App"].ToString().Trim().ToLowerInvariant();
            var nativeApp = appId.Length == 0 ? null
                : await db.Platform((c, tx) => c.ExecuteScalarAsync<Guid?>("select id from platform.native_apps where lower(bundle_id) = @appId", new { appId }, tx));
            await db.InTenant(m.TenantId, m.UserId, (c, tx) => c.ExecuteAsync(@"
                insert into app.device_tokens (tenant_id, user_id, native_app_id, platform, token)
                values (app.current_tenant(), @user, @nativeApp, @Platform, @Token)
                on conflict (tenant_id, token) do update set user_id = excluded.user_id, native_app_id = excluded.native_app_id, platform = excluded.platform",
                new { user = m.UserId, nativeApp, input.Platform, input.Token }, tx));
            return Results.NoContent();
        });

        // Uscita dall'app: il telefono non riceve più le notifiche di questo utente
        g.MapDelete("/devices/{token}", async (HttpContext ctx, Db db, string token) =>
        {
            var m = ctx.Member();
            await db.InTenant(m.TenantId, m.UserId, (c, tx) => c.ExecuteAsync(
                "delete from app.device_tokens where token = @token and user_id = @user", new { token, user = m.UserId }, tx));
            return Results.NoContent();
        });

        // Preferenze: categorie che l'utente non vuole ricevere
        g.MapGet("/preferences", async (HttpContext ctx, Db db) =>
        {
            var m = ctx.Member();
            var muted = await db.InTenant(m.TenantId, m.UserId, (c, tx) => c.ExecuteScalarAsync<string[]>(
                "select muted_categories from app.notification_preferences where user_id = @user", new { user = m.UserId }, tx));
            return Results.Ok(new { mutedCategories = muted ?? [], categories = Categories });
        });

        g.MapPut("/preferences", async (HttpContext ctx, Db db, PreferencesInput input) =>
        {
            var m = ctx.Member();
            if (m.MemberId == Guid.Empty) throw ApiException.Forbidden();
            var muted = (input.MutedCategories ?? []).Distinct().ToArray();
            if (muted.Except(Categories).Any()) throw ApiException.Invalid("Categoria di notifica non valida.");
            await db.InTenant(m.TenantId, m.UserId, (c, tx) => c.ExecuteAsync(@"
                insert into app.notification_preferences (tenant_id, user_id, muted_categories) values (app.current_tenant(), @user, @muted)
                on conflict (tenant_id, user_id) do update set muted_categories = excluded.muted_categories", new { user = m.UserId, muted }, tx));
            return Results.NoContent();
        });
    }

    public static readonly string[] Categories = ["lessons", "schedule_changes", "attendance", "makeups", "events", "workshops", "teaching", "admin", "documents", "payments"];
}
