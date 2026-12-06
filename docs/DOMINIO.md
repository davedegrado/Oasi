# Dominio nekoair.com

| Indirizzo | Cosa mostra | Dove gira |
| --- | --- | --- |
| `https://nekoair.com` (e `www`) | NekoAir: elenco delle palestre, palestre ospitate in `/gyms/<palestra>/` | **Cloudflare Pages** (`apps/web`) |
| `https://oasimetropolitana.nekoair.com` | Oasi Metropolitana, con il suo marchio | **Cloudflare Pages** (stesso progetto) |
| `https://api.nekoair.com` | API | **Railway** (`apps/api`) |

La Web App è **una sola build** (`npm run build:web`, configurazione in `apps/web/.env.web`): su `nekoair.com`
si comporta da NekoAir, su un altro dominio la palestra è quella del dominio (tabella `platform.domains`).
Su Cloudflare Pages: `public/_redirects` manda ogni indirizzo interno a `index.html`, `public/_headers` imposta la
cache, `functions/manifest.webmanifest.js` dà a ogni palestra il suo manifest (chiesto all'API con `?host=`).
La demo e la versione di prova restano su GitHub Pages (`davedegrado.github.io/Oasi/`).

Per ora `nekoair.com` usa gli stessi servizi della prova (API su Railway, progetto Supabase `nekoair-staging`).
Quando si passerà al progetto Supabase di produzione cambieranno solo le variabili (API) e `apps/web/.env.web`.

## 1. Database: dominio di Oasi (fatto)

`db/seed/0120_oasi_dominio_nekoair.sql` registra `oasimetropolitana.nekoair.com` come dominio principale di Oasi.
Una nuova palestra con sottodominio: una riga in `platform.domains` (o `POST /v1/platform/tenants/{id}/domains`)
più il dominio personalizzato su Cloudflare Pages.

## 2. DNS su Cloudflare

Il dominio va gestito da Cloudflare (piano gratuito): Cloudflare → **Add a domain** → `nekoair.com`, poi presso
il registrar si sostituiscono i *nameserver* con i due indicati da Cloudflare (attivazione da pochi minuti a 24 ore).
Serve perché Cloudflare Pages accetta il dominio "nudo" `nekoair.com` solo se il DNS è su Cloudflare.

## 3. Railway: servizio API

1. **Variables** (aggiungere, lasciando le esistenti):
   - `Platform__Origins__1` = `https://nekoair.com`
   - `Platform__Origins__2` = `https://www.nekoair.com`
2. **Settings → Networking → Custom Domain** → `api.nekoair.com` (porta 8080) → **Connect** con Cloudflare:
   Railway crea da solo il CNAME `api` e il TXT di verifica. (Senza Connect: crearli a mano in Cloudflare →
   DNS, copiando i valori di Railway.)

## 4. Cloudflare Pages: Web App

1. Cloudflare → **Workers & Pages** → **Create** → **Pages** → **Connect to Git** → `davedegrado/Oasi`.
2. Impostazioni di build:
   - *Production branch*: `main`
   - *Root directory*: `apps/web`
   - *Build command*: `npm run build:web`
   - *Build output directory*: `dist-web`
   - variabile d'ambiente `NODE_VERSION` = `22`
3. Dopo il primo deploy: **Custom domains** → aggiungere `nekoair.com`, `www.nekoair.com`,
   `oasimetropolitana.nekoair.com`. Con il DNS su Cloudflare i record e i certificati si creano da soli.

Ogni push su `main` che tocca la Web App la ripubblica; i rami diversi da `main` producono anteprime `*.pages.dev`.

## 5. Supabase

Authentication → **URL Configuration**:
- *Site URL*: `https://nekoair.com`
- *Redirect URLs*: aggiungere `https://nekoair.com/**`, `https://*.nekoair.com/**`
  (lasciare `https://davedegrado.github.io/Oasi/app/**` per la versione di prova).

Servono ai link delle email (password dimenticata, inviti). Nient'altro da cambiare: l'API usa già l'indirizzo
del progetto Supabase e il dominio del sito non conta per il database. Facoltativi più avanti: SMTP proprio
(email da `@nekoair.com`) e dominio personalizzato di Supabase (a pagamento).

## 6. Prove

- `https://api.nekoair.com/health` e `/health/db` → ok
- `https://nekoair.com` → "Trova la tua palestra" con Oasi in elenco
- `https://oasimetropolitana.nekoair.com` → pagina di Oasi con l'accesso
- Su telefono, "Aggiungi alla schermata Home": su nekoair.com l'app si chiama NekoAir, sul sottodominio Oasi
