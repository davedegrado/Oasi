import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { DATA_SOURCE, applyTheme, demoTenant, fetchTenantConfig, setDemoBrand } from './config'
import { TenantContext } from './tenant-context'
import type { TenantConfig } from './types'
import { TENANT_PICKER, chooseTenant, chosenTenant } from '@/native/app'
import { TenantPicker } from './TenantPicker'

/** Carica la configurazione white-label e applica il tema prima di mostrare l'app */
export function TenantProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<TenantConfig | null>(() => (DATA_SOURCE === 'demo' ? demoTenant() : null))
  const [error, setError] = useState<string | null>(null)
  // App DY DYNAMITE: finché l'utente non sceglie la palestra si mostra l'elenco
  const [needsChoice, setNeedsChoice] = useState(() => TENANT_PICKER && !chosenTenant())

  useEffect(() => {
    if (DATA_SOURCE !== 'api' || needsChoice) return
    fetchTenantConfig().then(setConfig, (e: Error) => setError(e.message))
  }, [needsChoice])

  useEffect(() => {
    if (config) applyTheme(config)
  }, [config])

  const previewBrand = useCallback((slug: string) => {
    setDemoBrand(slug)
    setConfig(demoTenant())
  }, [])

  const changeGym = useCallback(() => {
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
          <p className="font-display text-xl font-bold">Palestra non trovata</p>
          <p className="mt-1 text-sm text-ink-muted">Questo indirizzo non è collegato a nessuna palestra. ({error})</p>
        </div>
      </div>
    )
  }
  if (!value) return <div className="min-h-dvh bg-page" aria-busy="true" />
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>
}
