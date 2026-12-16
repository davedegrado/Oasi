import { createContext } from 'react'
import type { Role } from '@/types'

export interface MeResponse {
  userId: string
  current: { tenantId: string; slug: string; name: string; memberId: string; roles: string[] } | null
  profile: { id: string; firstName: string; lastName: string; email: string | null } | null
}

export type AuthStatus = 'loading' | 'signedOut' | 'newPassword' | 'noAccess' | 'legal' | 'chooseRole' | 'ready' | 'error'

export interface LegalStatus {
  terms: { version: string; accepted: boolean }
  privacy: { version: string; accepted: boolean }
}

export interface AuthContextValue {
  status: AuthStatus
  me: MeResponse | null
  /** Ruoli dell'utente in questa palestra, nei termini dell'interfaccia */
  roles: Role[]
  error: string | null
  signIn: (email: string, password: string) => Promise<void>
  sendResetLink: (email: string) => Promise<void>
  signOut: () => Promise<void>
  retry: () => void
  /** Accetta termini e informativa nella versione mostrata dall'app (primo accesso o nuova versione) */
  acceptLegal: () => Promise<void>
  /** Nuova password scelta dopo il link "password dimenticata" */
  finishRecovery: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
