import { nativeHeaders } from '@/native/app'

/**
 * Web App della piattaforma (NekoAir): un unico indirizzo per tutte le palestre ospitate,
 * con la palestra nel percorso: <base>/gyms/<palestra>/…  (es. /Oasi/app/gyms/oasi-metropolitana/).
 * La palestra arriva all'API con X-Oasi-Tenant; l'API la accetta solo dalle origini della piattaforma.
 * Le palestre con dominio proprio (es. oasimetropolitana.nekoair.com) non usano questa modalità.
 */
export const PLATFORM: boolean = import.meta.env.VITE_PLATFORM === 'true'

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
  return gym ? `${BASE}gyms/${gym}` : undefined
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
