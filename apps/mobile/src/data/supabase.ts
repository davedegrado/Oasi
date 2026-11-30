import 'react-native-url-polyfill/auto'
import { AppState, Platform } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { apiConfigured, config } from '../config'

/**
 * Accesso con Supabase Auth: la sessione resta salvata sul telefono e il token
 * si rinnova da solo mentre l'app è in primo piano. Lo stesso token autentica le API.
 */
export const supabase: SupabaseClient | null = apiConfigured
  ? createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null

if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh()
    else supabase.auth.stopAutoRefresh()
  })
}
