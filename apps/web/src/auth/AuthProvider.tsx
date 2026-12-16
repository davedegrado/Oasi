import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Role } from '@/types'
import { DemoContext } from '@/context/demo-context'
import { apiRepository } from '@/services'
import { ApiError, api } from '@/services/api/http'
import { LEGAL_VERSIONS } from '@/legal/legal'
import { platformGym } from '@/platform/platform'
import { supabase } from './supabase'
import { AuthContext, type AuthStatus, type LegalStatus, type MeResponse } from './auth-context'

const ROLE_OF: Record<string, Role> = { admin: 'admin', teacher: 'insegnante', student: 'allieva', guardian: 'allieva' }
const ORDER: Role[] = ['allieva', 'insegnante', 'admin']
const roleKey = () => `nekoair-role${platformGym() ? `:${platformGym()}` : ''}`

function savedRole(): Role | null {
  try {
    return localStorage.getItem(roleKey()) as Role | null
  } catch {
    return null
  }
}
function saveRole(role: Role | null) {
  try {
    if (role) localStorage.setItem(roleKey(), role)
    else localStorage.removeItem(roleKey())
  } catch {
    /* storage non disponibile */
  }
}

/**
 * Accesso reale (Supabase Auth) per la versione collegata all'API.
 * Fornisce anche il contesto "persona" usato dalle schermate (lo stesso della demo):
 * ruolo scelto tra quelli dell'utente e il suo profilo nella palestra.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [me, setMe] = useState<MeResponse | null>(null)
  const [role, setRole] = useState<Role | null>(savedRole)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [legal, setLegal] = useState<LegalStatus | null>(null)
  // Link "password dimenticata": prima di entrare si sceglie la nuova password
  const [recovery, setRecovery] = useState(false)
  // Termini e informativa da accettare (primo accesso o nuova versione)
  const legalPending = !!legal && !(legal.terms.accepted && legal.privacy.accepted)

  const roles = useMemo(
    () => ORDER.filter((r) => (me?.current?.roles ?? []).some((x) => ROLE_OF[x] === r)),
    [me],
  )

  // Sessione: all'avvio e a ogni accesso/uscita
  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | undefined
    const loadMe = async () => {
      const client = await supabase()
      const { data } = await client.auth.getSession()
      if (cancelled) return
      if (!data.session) {
        setMe(null)
        setLegal(null)
        setStatus('signedOut')
        await apiRepository?.setViewer(null)
        return
      }
      setStatus('loading')
      try {
        const [result, legalStatus] = await Promise.all([
          api<MeResponse>('/v1/me'),
          // Un'API precedente a questa funzione risponde 404: nessuna accettazione da chiedere
          api<LegalStatus>('/v1/legal/status').catch((e) => {
            if (e instanceof ApiError && e.status === 404) return null
            throw e
          }),
        ])
        if (cancelled) return
        setLegal(legalStatus)
        setMe(result)
        if (!result.current) setStatus('noAccess')
      } catch (e) {
        if (cancelled) return
        setError((e as Error).message)
        setStatus('error')
      }
    }
    supabase().then((client) => {
      const { data } = client.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') setRecovery(true)
        if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') void loadMe()
      })
      unsubscribe = () => data.subscription.unsubscribe()
    })
    void loadMe()
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [attempt])

  // Ruolo: quello scelto (se l'utente lo ha), altrimenti l'unico disponibile
  const activeRole: Role | null = role && roles.includes(role) ? role : roles.length === 1 ? roles[0] : null

  // Dati: si leggono quando ruolo e profilo sono noti
  useEffect(() => {
    if (!me?.current || !activeRole || legalPending) return
    let cancelled = false
    apiRepository!
      .setViewer({ role: activeRole, memberId: me.current.memberId })
      .then(
        () => !cancelled && setStatus('ready'),
        (e: Error) => {
          if (cancelled) return
          setError(e.message)
          setStatus('error')
        },
      )
    return () => {
      cancelled = true
    }
  }, [me, activeRole, legalPending])

  const choose = useCallback((r: Role) => {
    setStatus('loading')
    setRole(r)
    saveRole(r)
  }, [])

  const signOut = useCallback(async () => {
    saveRole(null)
    setRole(null)
    await (await supabase()).auth.signOut()
  }, [])

  // Profilo noto ma ruolo da scegliere (più ruoli nella palestra)
  const effectiveStatus: AuthStatus = recovery
    ? 'newPassword'
    : status === 'loading' && me?.current && legalPending ? 'legal' : status === 'loading' && me?.current && !activeRole ? 'chooseRole' : status

  const acceptLegal = useCallback(async () => {
    try {
      await api('/v1/legal/accept', { method: 'POST', body: { termsVersion: LEGAL_VERSIONS.terms, privacyVersion: LEGAL_VERSIONS.privacy } })
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) throw new Error('I testi sono stati aggiornati: ricarica la pagina per leggere la versione in vigore.')
      throw e
    }
    setLegal((l) => l && { terms: { ...l.terms, accepted: true }, privacy: { ...l.privacy, accepted: true } })
  }, [])

  const auth = useMemo(
    () => ({
      status: effectiveStatus,
      me,
      roles,
      error,
      signIn: async (email: string, password: string) => {
        const { error: e } = await (await supabase()).auth.signInWithPassword({ email: email.trim(), password })
        if (e) throw new Error(e.message === 'Invalid login credentials' ? 'Email o password non corrette.' : e.message)
      },
      sendResetLink: async (email: string) => {
        const { error: e } = await (await supabase()).auth.resetPasswordForEmail(email.trim(), { redirectTo: location.href })
        if (e) throw new Error(e.message)
      },
      signOut,
      retry: () => {
        setError(null)
        setAttempt((a) => a + 1)
      },
      acceptLegal,
      finishRecovery: () => setRecovery(false),
    }),
    [effectiveStatus, me, roles, error, signOut, acceptLegal],
  )

  // Le schermate usano la "persona" della demo: qui è l'utente collegato, nel ruolo scelto
  const persona = useMemo(
    () => ({
      persona: status === 'ready' && !recovery && activeRole && me?.current ? { role: activeRole, userId: me.current.memberId } : null,
      roles,
      selectRole: (r: Role) => roles.includes(r) && choose(r),
      enterAs: (r: Role) => roles.includes(r) && choose(r),
      setUserId: () => undefined,
      exit: () => void signOut(),
    }),
    [status, recovery, activeRole, me, roles, choose, signOut],
  )

  return (
    <AuthContext.Provider value={auth}>
      <DemoContext.Provider value={persona}>{children}</DemoContext.Provider>
    </AuthContext.Provider>
  )
}
