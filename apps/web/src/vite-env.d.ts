/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DATA_SOURCE?: 'demo' | 'api'
  readonly VITE_API_URL?: string
  readonly VITE_ROUTER?: 'memory' | 'hash' | 'browser'
  /** App nativa (Capacitor): identificativo dell'app, mandato alle API come X-Oasi-App */
  readonly VITE_NATIVE_APP_ID?: string
  /** App con il marchio di una palestra: la sua palestra (slug) */
  readonly VITE_TENANT_SLUG?: string
  /** App NekoAir: l'utente sceglie la palestra */
  readonly VITE_TENANT_PICKER?: string
}

interface ImportMetaEnv {
  /** Web App della piattaforma: palestra nel percorso (/gyms/<palestra>/) */
  readonly VITE_PLATFORM?: string
  /** Indirizzi della piattaforma (es. nekoair.com,www.nekoair.com): lì si sceglie la palestra; altrove la palestra è quella del dominio */
  readonly VITE_PLATFORM_HOSTS?: string
  /** 'runtime': icona e manifest scelti dall'indirizzo (build "web" per nekoair.com e i domini delle palestre) */
  readonly VITE_IDENTITY?: string
  /** Supabase Auth: indirizzo del progetto e chiave pubblica ("publishable") */
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_KEY?: string
  /** Solo sviluppo locale: token di prova al posto dell'accesso con Supabase */
  readonly VITE_DEV_TOKEN?: string
}
