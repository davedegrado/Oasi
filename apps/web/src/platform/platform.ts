import { nativeHeaders } from '@/native/app'

/**
 * Web App della piattaforma (NekoAir): un unico indirizzo per tutte le palestre ospitate,
 * con la palestra nel percorso: <base>/gyms/<palestra>/…  (es. /Oasi/app/gyms/oasi-metropolitana/).
 * La palestra arriva all'API con X-Oasi-Tenant; l'API la accetta solo dalle origini della piattaforma.
 * Le palestre con dominio proprio (es. oasimetropolitana.nekoair.com) non usano questa modalità.
 */
const PLATFORM_HOSTS = (import.meta.env.VITE_PLATFORM_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean)

/**
 * Modalità piattaforma: forzata dalla build (VITE_PLATFORM=true, es. GitHub Pages) oppure decisa dall'indirizzo:
 * su nekoair.com si sceglie la palestra; su <palestra>.nekoair.com (o un dominio della palestra) la palestra
 * è quella del dominio e la riconosce l'API. Una sola build serve tutti gli indirizzi.
 */
export const PLATFORM: boolean =
  import.meta.env.VITE_PLATFORM === 'true' ||
  (typeof location !== 'undefined' && PLATFORM_HOSTS.includes(location.hostname.toLowerCase()))

const BASE = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`

/** Palestra indicata nel percorso (solo nella Web App della piattaforma) */
export function platformGym(): string | null {
  if (!PLATFORM || typeof location === 'undefined') return null
  const path = location.pathname.startsWith(BASE) ? location.pathname.slice(BASE.length) : ''
  return /^gyms\/([a-z0-9-]+)/.exec(path)?.[1] ?? null
}

/** Base delle rotte della palestra (per il router) */
export function gymBasename(): string | undefined {
  const gym = platformGym()
  if (gym) return `${BASE}gyms/${gym}`
  // Elenco palestre della piattaforma: le pagine pubbliche (es. /termini) stanno sotto la base
  return PLATFORM && BASE !== '/' ? BASE.slice(0, -1) : undefined
}

export const gymUrl = (slug: string) => `${BASE}gyms/${slug}/`
export const platformHome = () => BASE

/** Header che indicano all'API la palestra: app nativa oppure palestra nel percorso */
export function tenantHeaders(): Record<string, string> {
  const headers = nativeHeaders()
  const gym = platformGym()
  if (gym) headers['X-Oasi-Tenant'] = gym
  return headers
}
