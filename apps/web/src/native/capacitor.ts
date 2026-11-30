import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import { PushNotifications } from '@capacitor/push-notifications'

const PUSH_TOKEN_KEY = 'oasi-push-token'

/** Token delle notifiche push del telefono (da registrare sulle API dopo l'accesso: POST /v1/notifications/devices) */
export function pushToken(): string | null {
  try {
    return localStorage.getItem(PUSH_TOKEN_KEY)
  } catch {
    return null
  }
}

/**
 * Comportamento da app nativa quando la Web App gira dentro Capacitor (iOS/Android).
 * Sul web non fa nulla.
 */
export async function setupNativeApp() {
  if (!Capacitor.isNativePlatform()) return
  document.documentElement.classList.add('native-app')

  // Barra di stato scura su sfondo chiaro, come il resto dell'app
  await StatusBar.setStyle({ style: Style.Light }).catch(() => {})

  // Android: il tasto "indietro" torna alla pagina precedente; dalla prima pagina esce dall'app
  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back()
    else void App.exitApp()
  })

  // Notifiche push: permesso, poi il token del telefono resta salvato per registrarlo sulle API
  try {
    const permission = await PushNotifications.requestPermissions()
    if (permission.receive === 'granted') {
      void PushNotifications.addListener('registration', ({ value }) => {
        try {
          localStorage.setItem(PUSH_TOKEN_KEY, value)
        } catch {
          /* ignora */
        }
      })
      // Tocco su una notifica: apre la pagina collegata (campo "link" della notifica)
      void PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const link = (notification.data as { link?: string } | undefined)?.link
        if (link) window.location.hash = link
      })
      await PushNotifications.register()
    }
  } catch {
    /* push non configurate in questa build (servono i file di Firebase/APNs) */
  }

  // La splash si chiude quando l'app ha disegnato la prima schermata
  requestAnimationFrame(() => void SplashScreen.hide().catch(() => {}))
}
