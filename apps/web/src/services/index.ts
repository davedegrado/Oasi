import { LocalRepository } from './localRepository'
import { ApiRepository } from './api/apiRepository'
import type { OasiRepository } from './repository'
import { DATA_SOURCE } from '@/tenant/config'

/**
 * Punto unico di scelta dell'implementazione dati:
 * - demo: dati dimostrativi salvati nel browser;
 * - api: versione "ufficiale", dati letti e scritti tramite l'API (con l'accesso dell'utente).
 */
export const apiRepository: ApiRepository | null = DATA_SOURCE === 'api' ? new ApiRepository() : null
export const repository: OasiRepository = apiRepository ?? new LocalRepository()

export type { OasiRepository }
