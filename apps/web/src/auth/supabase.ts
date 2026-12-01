import type { SupabaseClient } from '@supabase/supabase-js'
import { platformGym } from '@/platform/platform'

/**
 * Accesso con Supabase Auth (solo versione collegata all'API). URL e chiave "publishable"
 * sono pubblici per definizione: i dati restano protetti dall'API e dalle regole del database.
 * La libreria si carica solo qui, così la demo (senza accesso) non la scarica.
 */
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY

/** Solo sviluppo locale: token di prova firmato con la chiave di sviluppo dell'API (mai nelle build pubblicate) */
const devToken = import.meta.env.DEV ? import.meta.env.VITE_DEV_TOKEN : undefined

export const AUTH_ENABLED = Boolean((url && key) || devToken)

let client: Promise<SupabaseClient> | null = null

export function supabase(): Promise<SupabaseClient> {
  if (!AUTH_ENABLED) return Promise.reject(new Error('Accesso non configurato (VITE_SUPABASE_URL, VITE_SUPABASE_KEY).'))
  if (devToken) client ??= Promise.resolve(devClient(devToken))
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // Una sessione per palestra: entrare in una palestra non apre le altre
        storageKey: `nekoair-auth${platformGym() ? `:${platformGym()}` : ''}`,
      },
    }),
  )
  return client
}

export async function accessToken(): Promise<string | null> {
  if (!AUTH_ENABLED) return null
  const { data } = await (await supabase()).auth.getSession()
  return data.session?.access_token ?? null
}

function devClient(token: string): SupabaseClient {
  const session = { access_token: token }
  return {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signInWithPassword: async () => ({ error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      signOut: async () => ({ error: null }),
    },
  } as unknown as SupabaseClient
}
