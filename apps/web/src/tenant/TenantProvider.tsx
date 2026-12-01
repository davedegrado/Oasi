import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DATA_SOURCE, applyTheme, demoTenant, fetchTenantConfig, setDemoBrand } from './config'
import { TenantContext } from './tenant-context'
import type { TenantConfig } from './types'
import { TENANT_PICKER, chooseTenant, chosenTenant } from '@/native/app'
import { TenantPicker } from './TenantPicker'
import { ApiError } from '@/services/api/http'
import { PLATFORM, gymUrl, platformGym, platformHome } from '@/platform/platform'

/** Carica la configurazione white-label e applica il tema prima di mostrare l'app */
export function TenantProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<TenantConfig | null>(() => (DATA_SOURCE === 'demo' ? demoTenant() : null))
  const [error, setError] = useState<{ notFound: boolean; message: string } | null>(null)
  // App NekoAir: finché l'utente non sceglie la palestra si mostra l'elenco
  const [needsChoice, setNeedsChoice] = useState(() => (TENANT_PICKER && !chosenTenant()) || (PLATFORM && !platformGym()))

  useEffect(() => {
    if (DATA_SOURCE !== 'api' || needsChoice) return
    fetchTenantConfig().then(setConfig, (e: Error) => setError({ notFound: e instanceof ApiError && e.status === 404, message: e.message }))
  }, [needsChoice])

  useEffect(() => {
    if (config) applyTheme(config)
  }, [config])

  const previewBrand = useCallback((slug: string) => {
    setDemoBrand(slug)
    setConfig(demoTenant())
  }, [])

  const changeGym = useCallback(() => {
    // Web App della piattaforma: la palestra è nel percorso, si torna all'elenco
    if (PLATFORM) return location.assign(platformHome())
    chooseTenant(null)
    setNeedsChoice(true)
  }, [])

  const value = useMemo(
    () => (config ? { config, previewBrand, changeGym, hasModule: (key: string) => config.modules.includes(key) } : null),
    [config, previewBrand, changeGym],
  )

  if (needsChoice)
    return (
      <TenantPicker
        onChoose={(slug) => {
          if (PLATFORM) return location.assign(gymUrl(slug))
          chooseTenant(slug)
          setError(null)
          if (DATA_SOURCE === 'demo') setConfig(demoTenant())
          else setConfig(null)
          setNeedsChoice(false)
        }}
      />
    )

  if (error) {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="font-display text-xl font-bold">{error.notFound ? 'Palestra non trovata' : 'Servizio non raggiungibile'}</p>
          <p className="mt-1 text-sm text-ink-muted">
            {error.notFound ? 'Questo indirizzo non è collegato a nessuna palestra.' : `${error.message} Riprova tra poco.`}
          </p>
          {!error.notFound && (
            <button type="button" onClick={() => location.reload()} className="mt-4 mr-2 inline-block rounded-full border border-line px-5 py-2.5 text-sm font-semibold">
              Riprova
            </button>
          )}
          {PLATFORM && error.notFound && (
            <a href={platformHome()} className="mt-4 inline-block rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white">
              Vai all’elenco delle palestre
            </a>
          )}
        </div>
      </div>
    )
  }
  if (!value) return <div className="min-h-dvh bg-page" aria-busy="true" />
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>
}
