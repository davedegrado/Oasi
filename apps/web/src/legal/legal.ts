import terms from './terms.md?raw'
import privacy from './privacy.md?raw'

export type LegalDoc = 'terms' | 'privacy'

/**
 * Versione in vigore dei testi. Va cambiata insieme a quella dell'API (Legal__TermsVersion /
 * Legal__PrivacyVersion su Railway): chi non ha accettato la nuova versione la vede al prossimo accesso.
 */
export const LEGAL_VERSIONS: Record<LegalDoc, string> = { terms: '2026-12-15', privacy: '2026-12-15' }

export const LEGAL: Record<LegalDoc, { title: string; path: string; text: string }> = {
  terms: { title: 'Termini di servizio', path: '/termini', text: terms },
  privacy: { title: 'Informativa privacy', path: '/privacy', text: privacy },
}

/** Il testo contiene ancora dati da completare ([[...]]): è una bozza */
export const isDraft = (doc: LegalDoc) => LEGAL[doc].text.includes('[[')

export const formatVersion = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split('-').reverse().join('/') : v)
