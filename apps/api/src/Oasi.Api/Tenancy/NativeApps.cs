using Dapper;
using Microsoft.Extensions.Caching.Memory;
using Oasi.Api.Infrastructure;

namespace Oasi.Api.Tenancy;

/// <summary>App native registrate (platform.native_apps)</summary>
public static class NativeApps
{
    /// <summary>L'app indicata è quella con la scelta della palestra (DY DYNAMITE)?</summary>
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
