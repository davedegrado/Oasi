# Dominio nekoair.com

| Indirizzo | Cosa mostra | Servizio Railway |
| --- | --- | --- |
| `https://nekoair.com` (e `www`) | NekoAir: elenco delle palestre, palestre ospitate in `/gyms/<palestra>/` | **web** (`apps/web`) |
| `https://oasimetropolitana.nekoair.com` | Oasi Metropolitana, con il suo marchio | **web** (stesso servizio) |
| `https://api.nekoair.com` | API | **api** (`apps/api`) |

La Web App è **una sola build** (`npm run build:web`, configurazione in `apps/web/.env.web`): su `nekoair.com`
si comporta da NekoAir, su un altro dominio la palestra è quella del dominio (tabella `platform.domains`).
Il server (Caddy, `apps/web/Caddyfile`) serve i file, rimanda ogni indirizzo interno a `index.html` e chiede
all'API il manifest della palestra (`/manifest.webmanifest` → `/v1/public/manifest.webmanifest?host=…`).
La demo e la versione di prova restano su GitHub Pages (`davedegrado.github.io/Oasi/`).

Per ora `nekoair.com` usa gli stessi servizi della prova (API su Railway, progetto Supabase `nekoair-staging`).
Quando si passerà al progetto Supabase di produzione cambieranno solo le variabili (API) e `apps/web/.env.web`.

## 1. Database: dominio di Oasi

Actions → *Database di prova (Supabase)* → **Run workflow** con "dati dimostrativi" spuntato: applica solo il
nuovo `db/seed/0120_oasi_dominio_nekoair.sql` (gli altri sono già applicati e vengono saltati), che registra
`oasimetropolitana.nekoair.com` come dominio principale di Oasi.

Una nuova palestra con sottodominio: una riga in `platform.domains` (o `POST /v1/platform/tenants/{id}/domains`)
più il dominio su Railway e il record DNS.

## 2. Railway: servizio **api**

1. **Variables** (aggiungere, lasciando le esistenti):
   - `Platform__Origins__1` = `https://nekoair.com`
   - `Platform__Origins__2` = `https://www.nekoair.com`
   (`Platform__Origins__0` = `https://davedegrado.github.io` resta per la versione di prova.)
2. **Settings → Networking → Custom Domain**: `api.nekoair.com`. Railway mostra il record DNS da creare.

## 3. Railway: nuovo servizio **web**

1. Nel progetto: **New → GitHub Repo** → `davedegrado/Oasi`.
2. **Settings → Source**: *Root Directory* `apps/web`, *Branch* `main` (build con `apps/web/Dockerfile`,
   controllo di salute `/health`: `apps/web/railway.json`). Regione Europa.
3. **Variables**: nessuna obbligatoria. `API_ORIGIN` (predefinito `https://api.nekoair.com`) serve solo se
   l'API cambia indirizzo.
4. **Settings → Networking → Custom Domain**: aggiungere `nekoair.com`, `www.nekoair.com` e
   `oasimetropolitana.nekoair.com`. Per ciascuno Railway mostra il record DNS da creare.

## 4. DNS (dal pannello del registrar)

Creare **esattamente** i record che Railway mostra per ciascun dominio (di solito un CNAME verso un indirizzo
`….up.railway.app`, a volte con un record TXT di verifica). Il certificato HTTPS lo rilascia Railway quando il
record è visibile (da pochi minuti a qualche ora).

| Nome | Tipo | Valore |
| --- | --- | --- |
| `api` | CNAME | quello indicato da Railway per `api.nekoair.com` |
| `oasimetropolitana` | CNAME | quello indicato da Railway per `oasimetropolitana.nekoair.com` |
| `www` | CNAME | quello indicato da Railway per `www.nekoair.com` |
| `@` (nekoair.com) | CNAME/ALIAS | quello indicato da Railway per `nekoair.com` |

Il dominio "nudo" (`@`) non accetta un CNAME presso molti registrar. Due strade:
- spostare la gestione DNS su **Cloudflare** (gratuito), che lo permette ("CNAME flattening"); in Cloudflare
  lasciare i record in modalità **DNS only** (nuvola grigia), così il certificato lo gestisce Railway;
- oppure usare l'inoltro del registrar da `nekoair.com` a `https://www.nekoair.com`.

Più avanti, per non aggiungere un record per ogni palestra: dominio jolly `*.nekoair.com` sul servizio web,
se il piano Railway e il DNS lo consentono (i record specifici come `api` restano prioritari).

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
