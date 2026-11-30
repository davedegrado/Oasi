import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { apiConfigured } from '../config'
import { ApiBackend } from './api'
import { DEMO_PERSONAS, DemoBackend } from './demo'
import { prefs, prepareStorage } from './storage'
import { supabase } from './supabase'
import type { Backend, DemoPersona } from './types'

interface SessionState {
  ready: boolean
  backend: Backend | null
  /** Modalità dimostrativa: entra come uno dei profili di prova */
  enterDemo(persona: DemoPersona): Promise<void>
  /** Backend reale: accesso con email e password (Supabase Auth) */
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
}

const SessionContext = createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [backend, setBackend] = useState<Backend | null>(null)

  // Avvio: prepara la memoria della demo e riprende l'ultima sessione (demo o reale)
  useEffect(() => {
    void (async () => {
      try {
        await prepareStorage()
        const mode = await prefs.get('mode')
        if (mode === 'api' && supabase) {
          const { data } = await supabase.auth.getSession()
          if (data.session) setBackend(await ApiBackend.connect())
        } else if (mode === 'demo') {
          const id = await prefs.get('persona')
          const found = DEMO_PERSONAS.find((p) => p.id === id)
          if (found) setBackend(new DemoBackend(found))
        }
      } catch {
        // Sessione non più valida: si torna alla schermata di accesso
      } finally {
        setReady(true)
      }
    })()
  }, [])

  const enterDemo = useCallback(async (persona: DemoPersona) => {
    await prefs.set('mode', 'demo')
    await prefs.set('persona', persona.id)
    setBackend(new DemoBackend(persona))
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Backend non configurato.')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Email o password non corrette.' : error.message)
    const connected = await ApiBackend.connect()
    await prefs.set('mode', 'api')
    setBackend(connected)
  }, [])

  const signOut = useCallback(async () => {
    await backend?.signOut()
    await prefs.remove('mode')
    setBackend(null)
  }, [backend])

  return <SessionContext.Provider value={{ ready, backend, enterDemo, signIn, signOut }}>{children}</SessionContext.Provider>
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession va usato dentro SessionProvider')
  return ctx
}

/** Il backend della sessione corrente (le schermate dopo l'accesso) */
export function useBackend(): Backend {
  const { backend } = useSession()
  if (!backend) throw new Error('Nessuna sessione attiva')
  return backend
}

/**
 * Carica dati dal backend e li ricarica quando cambiano (dopo un'azione dell'utente).
 * `reload` serve al trascinamento verso il basso.
 */
export function useLoad<T>(load: (b: Backend) => Promise<T>, deps: unknown[] = []) {
  const backend = useBackend()
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      setData(await load(backend))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossibile caricare i dati')
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, ...deps])

  useEffect(() => {
    void reload()
    return backend.subscribe(() => void reload())
  }, [backend, reload])

  return { data, error, loading, reload }
}

export { apiConfigured }
