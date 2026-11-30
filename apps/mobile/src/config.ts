/**
 * Configurazione dell'app (variabili EXPO_PUBLIC_*, lette in fase di build).
 * Senza URL dell'API e chiavi di Supabase l'app funziona in modalità dimostrativa,
 * con gli stessi dati e le stesse regole della demo web.
 *
 * EXPO_PUBLIC_API_URL            es. https://oasi-api.up.railway.app
 * EXPO_PUBLIC_SUPABASE_URL       es. https://xxxx.supabase.co
 * EXPO_PUBLIC_SUPABASE_ANON_KEY  chiave pubblica (anon) di Supabase: non è un segreto
 * EXPO_PUBLIC_TENANT_APP_ID      identificativo dell'app della palestra (header X-Oasi-App)
 */
export const config = {
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, ''),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  tenantAppId: process.env.EXPO_PUBLIC_TENANT_APP_ID ?? 'it.oasimetropolitana.app',
}

export const apiConfigured = !!(config.apiUrl && config.supabaseUrl && config.supabaseAnonKey)
