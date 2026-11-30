/**
 * Versione mobile di web/src/lib/assets.ts (che usa import.meta di Vite).
 * Le foto dimostrative si leggono dalla demo pubblicata della Web App.
 */
const BASE = process.env.EXPO_PUBLIC_ASSETS_URL ?? 'https://davedegrado.github.io/Oasi/'

export const photo = (file: string) => `${BASE}images/photos/${file}.webp`
export const asset = (path: string) => `${BASE}${path}`
