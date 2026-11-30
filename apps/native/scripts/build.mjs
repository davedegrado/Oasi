#!/usr/bin/env node
/**
 * Prepara l'app nativa (iOS e Android) di una variante: stessa Web App, configurazione diversa.
 *
 *   node scripts/build.mjs <variante> [--platforms ios,android]
 *
 * Varianti (cartella flavors/):
 *   - "branded": app con il marchio di una palestra (es. oasi.json). La pubblica la palestra,
 *     con il proprio account sviluppatore (App Review Guidelines 4.2.6).
 *   - "picker": app DY DYNAMITE (dydynamite.json): un unico binario, l'utente sceglie la palestra.
 *
 * Passi: 1) build della Web App con la configurazione della variante (../web → www/);
 * 2) capacitor.config.json; 3) progetti iOS/Android (rigenerati se cambia variante, perché
 * l'identificativo dell'app è scritto nei progetti nativi); 4) icone e splash; 5) cap sync.
 * Le cartelle ios/ e android/ sono generate: non si modificano a mano.
 *
 * Variabili facoltative: VITE_DATA_SOURCE=api e VITE_API_URL=https://... per usare il backend reale.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const web = resolve(root, '../web')
const args = process.argv.slice(2)
const name = args.find((a) => !a.startsWith('--'))
const platforms = (args.find((a) => a.startsWith('--platforms='))?.split('=')[1] ?? 'ios,android').split(',').filter(Boolean)

if (!name || !existsSync(join(root, 'flavors', `${name}.json`))) {
  console.error('Uso: node scripts/build.mjs <variante>   (varianti: flavors/*.json, es. oasi, dydynamite)')
  process.exit(1)
}
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error(`Capacitor 9 richiede Node 24 o successivo (in uso: ${process.versions.node}).`)
  process.exit(1)
}

const flavor = JSON.parse(readFileSync(join(root, 'flavors', `${name}.json`), 'utf8'))
if (!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(flavor.appId)) throw new Error(`appId non valido: ${flavor.appId}`)
if (flavor.kind === 'branded' && !flavor.tenantSlug) throw new Error('Una variante "branded" deve indicare tenantSlug.')
const run = (cmd, cmdArgs, opts = {}) => execFileSync(cmd, cmdArgs, { stdio: 'inherit', cwd: root, ...opts })
const npx = (...a) => run('npx', a)

console.log(`\n▶ Variante ${name}: ${flavor.appName} (${flavor.appId}), ${flavor.kind === 'picker' ? 'scelta della palestra' : `palestra ${flavor.tenantSlug}`}`)

// 1) Web App con la configurazione della variante
run('npm', ['run', 'build:native'], {
  cwd: web,
  env: {
    ...process.env,
    VITE_NATIVE_APP_ID: flavor.appId,
    VITE_TENANT_SLUG: flavor.kind === 'branded' ? flavor.tenantSlug : '',
    VITE_TENANT_PICKER: flavor.kind === 'picker' ? 'true' : '',
    VITE_ROUTER: 'hash',
    VITE_DATA_SOURCE: process.env.VITE_DATA_SOURCE ?? 'demo',
  },
})

// 2) Configurazione di Capacitor
const config = {
  appId: flavor.appId,
  appName: flavor.appName,
  webDir: 'www',
  backgroundColor: flavor.splashBackground,
  ios: { contentInset: 'never' },
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: flavor.splashBackground, showSpinner: false },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
}
writeFileSync(join(root, 'capacitor.config.json'), JSON.stringify(config, null, 2) + '\n')

// 3) Progetti nativi: rigenerati quando cambia la variante
const marker = join(root, '.variant')
const previous = existsSync(marker) ? readFileSync(marker, 'utf8').trim() : null
if (previous !== name) for (const p of ['ios', 'android']) rmSync(join(root, p), { recursive: true, force: true })
for (const p of platforms) if (!existsSync(join(root, p))) npx('cap', 'add', p)

// 4) Icone e splash dal logo della variante
const resources = join(root, 'resources')
rmSync(resources, { recursive: true, force: true })
mkdirSync(resources)
copyFileSync(resolve(root, flavor.icon), join(resources, 'icon-only.png'))
copyFileSync(resolve(root, flavor.icon), join(resources, 'icon-foreground.png'))
npx('capacitor-assets', 'generate', ...platforms.map((p) => `--${p}`),
  '--iconBackgroundColor', flavor.iconBackground, '--iconBackgroundColorDark', flavor.iconBackground,
  '--splashBackgroundColor', flavor.splashBackground, '--splashBackgroundColorDark', flavor.splashBackground)

// 5) Copia della Web App e dei plugin nei progetti nativi
npx('cap', 'sync', ...platforms.slice(0, platforms.length === 1 ? 1 : 0))
writeFileSync(marker, name + '\n')
console.log(`\n✓ ${flavor.appName} pronta. Apri il progetto: npx cap open ios | npx cap open android`)
