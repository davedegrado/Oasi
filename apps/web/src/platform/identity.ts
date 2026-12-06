import { asset } from '@/lib/assets'
import { PLATFORM } from './platform'

function setLink(rel: string, href: string, extra: Record<string, string> = {}) {
  let el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
  for (const [k, v] of Object.entries(extra)) el.setAttribute(k, v)
}

/**
 * Identità della pagina quando la build serve più indirizzi (build "web"):
 * - nekoair.com: icona, titolo e manifest di NekoAir (l'app che si installa è NekoAir);
 * - dominio di una palestra (es. oasimetropolitana.nekoair.com): manifest della palestra,
 *   generato dall'API e servito dallo stesso indirizzo (/manifest.webmanifest).
 */
export function applyPageIdentity() {
  if (import.meta.env.VITE_IDENTITY !== 'runtime') return
  if (PLATFORM) {
    document.title = 'NekoAir'
    setLink('icon', asset('icons-nekoair/favicon-32.png'), { type: 'image/png', sizes: '32x32' })
    setLink('apple-touch-icon', asset('icons-nekoair/apple-touch-icon.png'))
    setLink('manifest', asset('manifest-nekoair.webmanifest'))
    document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', 'NekoAir')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#000000')
  } else {
    setLink('manifest', '/manifest.webmanifest')
  }
}
