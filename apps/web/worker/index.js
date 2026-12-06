/**
 * Cloudflare Worker della Web App (nekoair.com e domini delle palestre).
 * I file statici (dist-web) li serve Cloudflare; ogni indirizzo interno riceve index.html
 * (not_found_handling: single-page-application). Il Worker risponde solo a /manifest.webmanifest:
 * - nekoair.com (e *.workers.dev): manifest di NekoAir;
 * - dominio di una palestra: manifest della palestra, chiesto all'API con ?host=<dominio>.
 * Variabili facoltative: API_ORIGIN, PLATFORM_HOSTS.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname !== '/manifest.webmanifest') return env.ASSETS.fetch(request)

    const host = url.hostname.toLowerCase()
    const platform = (env.PLATFORM_HOSTS || 'nekoair.com,www.nekoair.com').split(',').map((h) => h.trim().toLowerCase())
    const nekoair = () => env.ASSETS.fetch(new URL('/manifest-nekoair.webmanifest', url))
    if (platform.includes(host) || host.endsWith('.workers.dev') || host.endsWith('.pages.dev')) return nekoair()

    const api = (env.API_ORIGIN || 'https://api.nekoair.com').replace(/\/$/, '')
    try {
      const res = await fetch(`${api}/v1/public/manifest.webmanifest?host=${encodeURIComponent(host)}`)
      if (!res.ok) return nekoair()
      return new Response(await res.text(), {
        headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=300' },
      })
    } catch {
      return nekoair()
    }
  },
}
