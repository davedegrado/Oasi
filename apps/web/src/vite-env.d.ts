/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DATA_SOURCE?: 'demo' | 'api'
  readonly VITE_API_URL?: string
  readonly VITE_ROUTER?: 'memory' | 'hash' | 'browser'
  /** App nativa (Capacitor): identificativo dell'app, mandato alle API come X-Oasi-App */
  readonly VITE_NATIVE_APP_ID?: string
  /** App con il marchio di una palestra: la sua palestra (slug) */
  readonly VITE_TENANT_SLUG?: string
  /** App DY DYNAMITE: l'utente sceglie la palestra */
  readonly VITE_TENANT_PICKER?: string
}
