import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

/**
 * Versione NekoAir (palestre ospitate, modalità 'platform'): icona dell'app, titolo e manifest di NekoAir.
 * Le palestre con app personalizzata usano invece le proprie icone.
 */
function nekoairIdentity(base: string): Plugin {
  const manifest = {
    name: 'NekoAir',
    short_name: 'NekoAir',
    description: 'Lezioni, presenze, eventi e documenti della tua palestra.',
    lang: 'it',
    start_url: base,
    scope: base,
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      { src: `${base}icons-nekoair/icon-192.png`, sizes: '192x192', type: 'image/png' },
      { src: `${base}icons-nekoair/icon-512.png`, sizes: '512x512', type: 'image/png' },
      { src: `${base}icons-nekoair/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
  return {
    name: 'nekoair-identity',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest, null, 2) })
    },
    transformIndexHtml(html) {
      return html
        .replace(/<title>[^<]*<\/title>/, '<title>NekoAir</title>')
        .replace(/icons\/favicon-32\.png/g, 'icons-nekoair/favicon-32.png')
        .replace(/icons\/apple-touch-icon\.png/g, 'icons-nekoair/apple-touch-icon.png')
        .replace(/\s*<link rel="apple-touch-startup-image"[^>]*>/g, '')
        .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*/, '$1NekoAir')
        .replace(/(<meta property="og:title" content=")[^"]*/, '$1NekoAir')
        .replace(/(<meta property="og:description" content=")[^"]*/, '$1Lezioni, presenze, eventi e documenti della tua palestra.')
        .replace(/icons\/icon-512\.png/g, 'icons-nekoair/icon-512.png')
        .replace(/(<meta name="theme-color" content=")[^"]*/, '$1#000000')
        .replace('</head>', `  <link rel="manifest" href="${base}manifest.webmanifest" />\n  </head>`)
    },
  }
}

/**
 * Schermata di avvio (prima che l'app sia caricata) nelle build che servono più marchi ('web' e 'platform'):
 * su nekoair.com il logo NekoAir su nero; sul dominio di una palestra il suo logo, ricordato dall'ultima
 * apertura (alla prima solo la rotellina). Le immagini di avvio iOS di Oasi vengono tolte.
 */
function bootSplash(mode: string, base: string, platformHosts: string): Plugin {
  const hosts = JSON.stringify(platformHosts.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean))
  const forced = mode === 'platform'
  const script = `<script>(function(){try{var h=location.hostname.toLowerCase(),box=document.getElementById('boot'),img=document.getElementById('boot-logo'),sp=document.getElementById('boot-spinner');var gym=${forced ? `location.pathname.indexOf('/gyms/')>=0` : 'false'};if(${forced ? 'true' : `${hosts}.indexOf(h)>=0`}&&!gym){box.style.background='#000';img.src='${base}images/logo-nekoair.webp';img.alt='NekoAir';img.style.width='240px';img.style.height='auto';sp.style.borderColor='#333';sp.style.borderTopColor='#E45AA2';return}var l=null;try{l=localStorage.getItem('nekoair-splash-logo')}catch(e){}if(l){img.src=l;img.alt=''}else{img.style.display='none'}}catch(e){}})()</script>`
  return {
    name: 'boot-splash',
    transformIndexHtml(html) {
      return html
        .replace(/\s*<link rel="apple-touch-startup-image"[^>]*>/g, '')
        .replace(/\s*<!-- Splash screen iOS -->/, '')
        .replace('<style>@keyframes oasi-spin', `${script}\n      <style>@keyframes oasi-spin`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 'pages' (GitHub Pages) vive in una sottocartella: percorsi del manifest relativi
  const rel = mode === 'pages'
  const p = rel ? '' : '/'
  return {
  // mode 'artifact': build statica con percorsi relativi, senza service worker
  // mode 'native': la Web App dentro l'app iOS/Android (Capacitor), file locali e niente service worker
  // mode 'platform': versione collegata all'API, palestra nel percorso (<base>/gyms/<palestra>/); percorsi assoluti
  //   perché la stessa pagina risponde a ogni indirizzo delle palestre (APP_BASE, es. /Oasi/app/)
  // mode 'web': produzione su nekoair.com e sui domini delle palestre (una build, identità decisa dall'indirizzo)
  base: mode === 'platform' ? (process.env.APP_BASE ?? '/app/') : mode === 'artifact' || mode === 'pages' || mode === 'native' ? './' : '/',
  build: {
    chunkSizeWarningLimit: 800,
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    mode === 'platform' && nekoairIdentity(process.env.APP_BASE ?? '/app/'),
    (mode === 'platform' || mode === 'web') &&
      bootSplash(mode, mode === 'platform' ? (process.env.APP_BASE ?? '/app/') : '/', loadEnv(mode, process.cwd(), '').VITE_PLATFORM_HOSTS ?? ''),
    react(),
    tailwindcss(),
    VitePWA({
      disable: mode === 'artifact' || mode === 'native' || mode === 'platform' || mode === 'web',
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/favicon-32.png', 'icons/apple-touch-icon.png', 'images/logo-oasi.webp'],
      manifest: {
        id: rel ? './' : '/',
        name: 'Oasi Metropolitana',
        short_name: 'Oasi',
        description:
          'La webapp di Oasi Metropolitana per la danza aerea: calendario, archivio figure e progressi di cerchio e tessuti aerei.',
        lang: 'it',
        start_url: rel ? './' : '/',
        scope: rel ? './' : '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        categories: ['sports', 'health', 'lifestyle'],
        icons: [
          { src: `${p}icons/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${p}icons/icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${p}icons/icon-maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Solo precache dell'app shell: nessuna logica offline complessa in questa fase
        globPatterns: ['**/*.{js,css,html,woff2}', 'icons/icon-*.png', 'icons/favicon*', 'images/logo-oasi.webp'],
        navigateFallback: rel ? null : '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
}
})
