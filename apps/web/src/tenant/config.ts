import { DEMO_TENANTS, PLATFORM_DEFAULTS } from '@/data/tenants'
import type { TenantConfig } from './types'
import { FIXED_TENANT, TENANT_PICKER, chosenTenant } from '@/native/app'
import { API_URL, api } from '@/services/api/http'
import { PLATFORM } from '@/platform/platform'
import { asset } from '@/lib/assets'

/** Immagini del marchio: percorsi "/images/…" della Web App (anche sotto una sottocartella) o indirizzi completi */
const brandImage = (path: string | null) => (!path ? null : /^https?:/.test(path) ? path : asset(path.replace(/^\//, '')))

/** "demo" = dati locali (default); "api" = backend ASP.NET Core (VITE_API_URL) */
export const DATA_SOURCE: 'demo' | 'api' = import.meta.env.VITE_DATA_SOURCE === 'api' ? 'api' : 'demo'
export { API_URL }

const PREVIEW_KEY = 'oasi-demo-brand'

export function demoTenant(): TenantConfig {
  let slug: string | null = null
  try {
    slug = localStorage.getItem(PREVIEW_KEY)
  } catch {
    /* storage non disponibile */
  }
  // App nativa: palestra fissa (app con marchio) o scelta dall'utente (app NekoAir)
  if (FIXED_TENANT) slug = FIXED_TENANT
  else if (TENANT_PICKER) slug = chosenTenant()
  return DEMO_TENANTS.find((t) => t.slug === slug) ?? DEMO_TENANTS[0]
}

export function setDemoBrand(slug: string) {
  try {
    localStorage.setItem(PREVIEW_KEY, slug)
  } catch {
    /* ignora */
  }
}

interface ApiTenantConfig {
  tenant: { slug: string }
  branding: {
    appName: string
    shortName: string
    logoPath: string | null
    coverPath: string | null
    colors: Partial<TenantConfig['colors']>
    texts: Partial<TenantConfig['texts']>
    contacts: TenantConfig['contacts']
  }
  modules: string[]
}

/** Legge la configurazione del tenant dal backend (individuato dal dominio della pagina) */
export async function fetchTenantConfig(): Promise<TenantConfig> {
  const data = await api<ApiTenantConfig>('/v1/public/tenant-config', { auth: false })
  const b = data.branding
  return {
    slug: data.tenant.slug,
    appName: b.appName,
    shortName: b.shortName,
    logoUrl: brandImage(b.logoPath),
    coverUrl: brandImage(b.coverPath),
    colors: { ...PLATFORM_DEFAULTS.colors, ...b.colors },
    texts: { ...PLATFORM_DEFAULTS.texts, welcomeTitle: `Benvenuta in ${b.shortName}`, ...b.texts },
    contacts: b.contacts ?? {},
    modules: data.modules,
    source: 'api',
  }
}

/**
 * Applica il tema: le variabili CSS del design system (Tailwind v4) vengono
 * sovrascritte a runtime, quindi tutti i componenti cambiano colore senza
 * modifiche al codice.
 */
export function applyTheme(config: TenantConfig) {
  const root = document.documentElement.style
  const c = config.colors
  root.setProperty('--color-rosa-intenso', c.primary)
  root.setProperty('--color-cerchio', c.primary)
  // Dettagli e decorazioni: il colore d'accento del tenant, se configurato
  root.setProperty('--color-rosa', c.accent ?? c.primaryMid)
  root.setProperty('--color-accent', c.accent ?? c.primaryMid)
  // Tono secondario (badge "In progetto", avatar, riquadri): segue l'accento del tenant.
  // Leggermente scurito perché resti leggibile come testo su fondo chiaro.
  if (c.accent) {
    root.setProperty('--color-tessuti', `color-mix(in srgb, ${c.accent} 78%, black)`)
    root.setProperty('--color-tessuti-soft', `color-mix(in srgb, ${c.accent} 16%, white)`)
  } else {
    root.removeProperty('--color-tessuti')
    root.removeProperty('--color-tessuti-soft')
  }
  root.setProperty('--color-cipria', c.primarySoft)
  root.setProperty('--color-cerchio-soft', c.primarySoft)
  root.setProperty('--color-rosa-scuro', c.primaryStrong)
  // Superfici tenui: mai identiche allo sfondo, anche quando lo sfondo del tenant è bianco
  root.setProperty('--color-cipria-50', c.background.toUpperCase() === '#FFFFFF' ? `color-mix(in srgb, ${c.primarySoft} 35%, white)` : c.background)
  root.setProperty('--color-page', c.background)
  root.setProperty('--color-cipria-100', `color-mix(in srgb, ${c.primarySoft} 45%, white)`)
  root.setProperty('--color-line', `color-mix(in srgb, ${c.primarySoft} 60%, #ebe6e8)`)
  root.setProperty('--color-ink', c.ink)
  // Logo per la schermata di avvio della prossima apertura (dominio della palestra)
  if (config.source === 'api' && !PLATFORM) {
    try {
      if (config.logoUrl) localStorage.setItem('nekoair-splash-logo', config.logoUrl)
      else localStorage.removeItem('nekoair-splash-logo')
    } catch {
      /* storage non disponibile */
    }
  }
  // NekoAir (palestre ospitate): l'app installata resta "NekoAir", con la sua icona; la scheda indica la palestra
  document.title = PLATFORM ? `${config.appName} · NekoAir` : config.appName
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c.themeColor)
  if (!PLATFORM) document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', config.shortName)
}
