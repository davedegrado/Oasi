/**
 * Web App dentro un'app nativa (Capacitor). Due tipi di app, dallo stesso codice:
 * - app con il marchio della palestra (VITE_TENANT_SLUG): sempre quella palestra,
 *   pubblicata negli store dall'account sviluppatore della palestra;
 * - app DY DYNAMITE (VITE_TENANT_PICKER=true): l'utente sceglie la sua palestra.
 * Fuori dalle app native (sito web, PWA) nessuna di queste variabili è impostata.
 * Regole di Apple: App Review Guidelines 4.2.6 (app nate da un modello).
 */
export const NATIVE_APP_ID: string = import.meta.env.VITE_NATIVE_APP_ID ?? ''
export const FIXED_TENANT: string = import.meta.env.VITE_TENANT_SLUG ?? ''
export const TENANT_PICKER: boolean = import.meta.env.VITE_TENANT_PICKER === 'true'

const CHOSEN_KEY = 'oasi-app-tenant'

/** Palestra scelta nell'app DY DYNAMITE (resta salvata sul telefono) */
export function chosenTenant(): string | null {
  try {
    return localStorage.getItem(CHOSEN_KEY)
  } catch {
    return null
  }
}

export function chooseTenant(slug: string | null) {
  try {
    if (slug) localStorage.setItem(CHOSEN_KEY, slug)
    else localStorage.removeItem(CHOSEN_KEY)
  } catch {
    /* storage non disponibile */
  }
}

/** Header con cui l'app si presenta alle API: quale app, e nell'app DY DYNAMITE quale palestra */
export function nativeHeaders(): Record<string, string> {
  if (!NATIVE_APP_ID) return {}
  const headers: Record<string, string> = { 'X-Oasi-App': NATIVE_APP_ID }
  const chosen = TENANT_PICKER ? chosenTenant() : null
  if (chosen) headers['X-Oasi-Tenant'] = chosen
  return headers
}
