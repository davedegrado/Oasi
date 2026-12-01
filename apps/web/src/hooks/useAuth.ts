import { useContext } from 'react'
import { AuthContext } from '@/auth/auth-context'

/** Accesso reale (versione collegata all'API); null nella demo */
export function useAuth() {
  return useContext(AuthContext)
}
