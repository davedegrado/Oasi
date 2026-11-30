import AsyncStorage from '@react-native-async-storage/async-storage'

/**
 * Il repository della demo (condiviso con la Web App) salva su localStorage, che è sincrono.
 * Su iOS e Android non esiste: qui ne creiamo uno in memoria, caricato da AsyncStorage
 * all'avvio e salvato in AsyncStorage a ogni scrittura. Sul web resta quello del browser.
 */

export async function prepareStorage(): Promise<void> {
  const g = globalThis as unknown as { localStorage?: Storage; window?: { addEventListener?: unknown } }
  // Il repository ascolta l'evento "storage" del browser (più schede): su mobile non serve
  if (g.window && typeof g.window.addEventListener !== 'function') g.window.addEventListener = () => {}
  if (typeof g.localStorage !== 'undefined') return

  const memory = new Map<string, string>()
  const keys = await AsyncStorage.getAllKeys()
  for (const [k, v] of await AsyncStorage.multiGet(keys.filter((k) => k.startsWith('oasi-demo')))) {
    if (v !== null) memory.set(k, v)
  }
  const storage: Storage = {
    get length() {
      return memory.size
    },
    key: (i) => [...memory.keys()][i] ?? null,
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => {
      memory.set(k, String(v))
      void AsyncStorage.setItem(k, String(v))
    },
    removeItem: (k) => {
      memory.delete(k)
      void AsyncStorage.removeItem(k)
    },
    clear: () => {
      void AsyncStorage.multiRemove([...memory.keys()])
      memory.clear()
    },
  }
  g.localStorage = storage
}

/** Piccole preferenze dell'app (profilo demo scelto, ecc.) */
export const prefs = {
  get: (key: string) => AsyncStorage.getItem(`oasi-mobile:${key}`),
  set: (key: string, value: string) => AsyncStorage.setItem(`oasi-mobile:${key}`, value),
  remove: (key: string) => AsyncStorage.removeItem(`oasi-mobile:${key}`),
}
