/**
 * Cloudflare Pages Function: /manifest.webmanifest (l'app che si installa dal browser).
 * - nekoair.com (e le anteprime *.pages.dev): il manifest di NekoAir, file statico;
 * - dominio di una palestra (es. oasimetropolitana.nekoair.com): il manifest della palestra,
 *   chiesto all'API indicando il dominio (GET /v1/public/manifest.webmanifest?host=…).
 * Variabili facoltative del progetto Pages: API_ORIGIN, PLATFORM_HOSTS.
 */
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url)
  const host = url.hostname.toLowerCase()
  const platform = (env.PLATFORM_HOSTS || 'nekoair.com,www.nekoair.com').split(',').map((h) => h.trim().toLowerCase())
  const nekoair = () => env.ASSETS.fetch(new URL('/manifest-nekoair.webmanifest', url))

  if (platform.includes(host) || host.endsWith('.pages.dev')) return nekoair()

  const api = (env.API_ORIGIN || 'https://api.nekoair.com').replace(/\/$/, '')
  try {
    const res = await fetch(`${api}/v1/public/manifest.webmanifest?host=${encodeURIComponent(host)}`, { headers: { accept: 'application/manifest+json' } })
    if (!res.ok) return nekoair()
    return new Response(await res.text(), {
      headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=300' },
    })
  } catch {
    return nekoair()
  }
}
