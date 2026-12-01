using Dapper;
using Microsoft.Extensions.Caching.Memory;
using Oasi.Api.Infrastructure;

namespace Oasi.Api.Tenancy;

/// <summary>App native registrate (platform.native_apps)</summary>
public static class NativeApps
{
    /// <summary>L'app indicata è quella con la scelta della palestra (NekoAir)?</summary>
    public static async Task<bool> IsPicker(Db db, IMemoryCache cache, string appId)
    {
        var key = appId.Trim().ToLowerInvariant();
        if (key.Length == 0) return false;
        if (cache.TryGetValue($"picker:{key}", out bool cached)) return cached;
        var picker = await db.Platform((c, tx) => c.ExecuteScalarAsync<bool>(
            "select exists(select 1 from platform.native_apps where lower(bundle_id) = @key and kind = 'picker')", new { key }, tx));
        cache.Set($"picker:{key}", picker, TimeSpan.FromMinutes(5));
        return picker;
    }
}

/// <summary>
/// Origini della piattaforma (Platform:Origins, es. https://davedegrado.github.io o https://nekoair.com):
/// la Web App comune a tutte le palestre ospitate, che indica la palestra nel percorso (/gyms/&lt;slug&gt;)
/// e la passa all'API con X-Oasi-Tenant.
/// </summary>
public static class PlatformOrigins
{
    public static string[] Read(IConfiguration config) =>
        (config.GetSection("Platform:Origins").Get<string[]>() ?? []).Select(o => o.TrimEnd('/')).Where(o => o.Length > 0).ToArray();

    public static bool IsPlatform(HttpContext ctx)
    {
        var origin = ctx.Request.Headers.Origin.ToString().TrimEnd('/');
        if (origin.Length == 0) return false;
        var config = ctx.RequestServices.GetRequiredService<IConfiguration>();
        return Read(config).Contains(origin, StringComparer.OrdinalIgnoreCase);
    }
}
