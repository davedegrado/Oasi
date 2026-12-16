# Ambienti di NekoAir

| | Demo | Prova (staging) | Produzione |
| --- | --- | --- | --- |
| Web App | https://davedegrado.github.io/Oasi/ (dati dimostrativi nel browser) | https://davedegrado.github.io/Oasi/app/ (scelta della palestra, poi `/app/gyms/<palestra>/`) | https://nekoair.com e https://oasimetropolitana.nekoair.com (Cloudflare Workers, vedi `docs/DOMINIO.md`) |
| Database, accesso, file | — | Supabase `nekoair-staging` (organizzazione gratuita "Haineko") | Supabase, organizzazione Pro di Haineko |
| API | — | https://oasi-production.up.railway.app (Railway, `apps/api`, Dockerfile) | https://api.nekoair.com |

## Prova (staging)

Valori **pubblici** (possono stare nel codice):

- URL del progetto Supabase: `https://pzjvazfavjiryztojpqa.supabase.co`
- Chiave pubblica (publishable): `sb_publishable_ztKXt-YlgOiHfvBJnYfl1w_Qy11h_4j`
- Regione: Europa

Valori **segreti** (mai nel codice, mai in chat): si inseriscono solo nei pannelli dei servizi.

| Segreto | Dove si trova | Dove va |
| --- | --- | --- |
| Password del database | scelta alla creazione del progetto | dentro `STAGING_DATABASE_URL` |
| `STAGING_DATABASE_URL` | Supabase → **Connect** → *Session pooler* (sostituire `[YOUR-PASSWORD]`) | GitHub → Settings → Secrets and variables → Actions |
| `STAGING_OASI_API_PASSWORD` | da inventare (lunga, casuale): password del ruolo `oasi_api` usato dall'API | GitHub (come sopra) e Railway |
| Chiave segreta Supabase (`sb_secret_…`) | Supabase → Project Settings → API Keys | Railway (per i file) |
| `STAGING_DEMO_PASSWORD` | da inventare: password comune degli account di prova (atleti, insegnanti, segreteria) | GitHub (come sopra) |

## Database: migrazioni

GitHub → **Actions** → *Database di prova (Supabase)* → **Run workflow**.
Applica in ordine le migrazioni non ancora eseguite (`db/deploy/migrate.sh`, registro in `ops.schema_migrations`);
con "dati dimostrativi" carica una sola volta i seed di Oasi e Studio Prova. Si può rilanciare senza rischi.

Note sul progetto Supabase: Data API **spenta** (l'unico accesso al database è quello dell'API, ruolo `oasi_api`
senza privilegi di bypass, con RLS forzata); lo schema `public` resta vuoto.

## API su Railway (prova)

1. Railway → **New Project** → **Deploy from GitHub repo** → `davedegrado/Oasi`.
2. Nel servizio: **Settings** → **Source** → *Root Directory* `apps/api`, *Branch* `main`
   (il build usa `apps/api/Dockerfile`, il controllo di salute `/health`: vedi `apps/api/railway.json`).
   Regione: Europa.
3. **Variables** (valori senza virgolette):

| Variabile | Valore |
| --- | --- |
| `ConnectionStrings__Oasi` | `Host=<host del Session pooler>;Port=5432;Database=postgres;Username=oasi_api.pzjvazfavjiryztojpqa;SSL Mode=Require;Gss Encryption Mode=Disable` (senza password) |
| `Database__Password` | la stessa password di `STAGING_OASI_API_PASSWORD`, così com'è (anche con `;` o altri simboli) |
| `Auth__SupabaseUrl` | `https://pzjvazfavjiryztojpqa.supabase.co` |
| `Storage__SupabaseUrl` | `https://pzjvazfavjiryztojpqa.supabase.co` |
| `Storage__ServiceKey` | chiave segreta di Supabase (`sb_secret_…`) |
| `Storage__Bucket` | `oasi-private` |
| `Cors__ExtraOrigins__0` | `https://davedegrado.github.io` |
| `Platform__Origins__0` | `https://davedegrado.github.io` (Web App della piattaforma: la palestra arriva nel percorso `/gyms/<palestra>/`) |

   L'host del Session pooler è nella stringa `STAGING_DATABASE_URL`, dopo la `@` e prima di `:5432`
   (es. `aws-1-eu-central-1.pooler.supabase.com`). L'utente è `oasi_api.<id progetto>`: l'API usa il
   ruolo senza privilegi, mai `postgres`.
4. **Settings** → **Networking** → **Generate Domain**: indirizzo pubblico tipo `https://….up.railway.app`.
5. Prova: `https://….up.railway.app/health` risponde `{"status":"ok"}`.

Il bucket privato `oasi-private` lo crea il workflow del database (rilanciarlo una volta se il progetto
era già stato preparato prima di questa modifica).

Diagnostica: `https://….up.railway.app/health/db` dice se l'API raggiunge il database (senza mostrare dati
né password); all'avvio i Deploy Logs riportano "Database raggiunto" oppure il motivo dell'errore.

## Versione "ufficiale" su GitHub Pages (prova)

Il workflow *Demo su GitHub Pages* pubblica insieme la demo (radice) e la versione collegata all'API (`/app/`).
Configurazione pubblica in `apps/web/.env.platform` (indirizzo dell'API, progetto Supabase, chiave publishable).

- `https://davedegrado.github.io/Oasi/app/`: elenco delle palestre che hanno scelto di comparire
  (`platform.tenants.listed_in_app`).
- `https://davedegrado.github.io/Oasi/app/gyms/<palestra>/`: marchio, colori e dati della palestra; accesso con
  email e password (Supabase Auth). Chi ha più ruoli sceglie con quale entrare, e lo cambia dal menu.
  Sessione e ruolo sono salvati separatamente per ogni palestra.
- L'API accetta la palestra indicata nel percorso (`X-Oasi-Tenant`) solo dalle origini in `Platform__Origins`;
  ogni endpoint verifica comunque che l'utente faccia parte di quella palestra.

### Console di NekoAir (staff della piattaforma)

- Indirizzo: `https://nekoair.com/console`. Si apre solo agli account in `platform.staff` (ruolo `owner` o
  collaboratore con permessi).
- Cosa si fa: palestre (nuova, stato, funzioni incluse, indirizzi), configurazione di base (nomi, nome dell'app,
  colori, contatti, presenza nell'elenco di NekoAir), amministratori (invito con link da mandare anche a mano,
  revoca), eliminazione dei dati di prova, registro delle operazioni. **Non** mostra i dati degli iscritti.
- Primo accesso del titolare:
  1. GitHub → Settings → Secrets → Actions → nuovo segreto `PLATFORM_OWNER_EMAIL` (la tua email).
  2. Actions → *Database di prova (Supabase)* → Run workflow con "Registra il titolare come staff della console"
     (crea l'account se non esiste).
  3. Su `nekoair.com/console` → "Password dimenticata o primo accesso?" → link per email → scegli la password.
     Supabase → Authentication → URL Configuration → Redirect URLs deve contenere `https://nekoair.com/**`.

### Inviti

- Link `https://<dominio della palestra>/invito?token=…`, valido 72 ore e una sola volta. Lo crea la console
  (amministratori) o l'amministrazione della palestra (insegnanti, atleti); torna sempre a chi invita, così si
  può mandare anche senza email.
- Chi non ha un account sceglie la password nella pagina dell'invito: l'API crea l'account in Supabase Auth con
  l'email dell'invito già confermata (serve `Storage__ServiceKey` o `Auth__ServiceKey` su Railway). Chi ha già un
  account entra con la sua password e accetta.

### Termini di servizio e informativa privacy

- Pagine pubbliche nell'app: `/termini` e `/privacy` (su nekoair.com, sui domini delle palestre e in `/gyms/<palestra>/`).
  Link nella pagina di accesso, nell'elenco palestre e nel menu dell'account.
- Al primo accesso l'utente spunta le due caselle e accetta; l'accettazione è registrata in
  `platform.legal_acceptances` (utente, documento, versione, data, browser).
- Testi: `apps/web/src/legal/terms.md` e `privacy.md`. I dati da completare sono tra `[[…]]` e compaiono evidenziati
  con l'avviso "bozza" finché ce n'è almeno uno.
- **Nuova versione**: cambia `LEGAL_VERSIONS` in `apps/web/src/legal/legal.ts` e, nello stesso momento, su Railway
  `Legal__TermsVersion` / `Legal__PrivacyVersion` (senza variabili vale `2026-12-15`). Chi non ha accettato la
  nuova versione la vede al prossimo accesso. Se le due versioni non coincidono l'accettazione viene rifiutata.

### Account di prova

1. GitHub → Settings → Secrets → Actions → nuovo segreto `STAGING_DEMO_PASSWORD`.
2. Actions → *Database di prova (Supabase)* → **Run workflow** con "Crea o aggiorna gli account di prova"
   (e senza dati dimostrativi, già caricati). Il log elenca gli accessi creati, ad esempio:
   - `segreteria.oasi@oasi-metropolitana.demo` (amministrazione di Oasi)
   - `chiara.ferrari@oasi-metropolitana.demo` (insegnante)
   - `giulia.bianchi@oasi-metropolitana.demo` (atleta)
   - `marta.prova@studio-prova.demo` (Studio Prova: insegnante e amministrazione)

   Le email sono inventate: nessun messaggio parte verso indirizzi reali. La password è quella del segreto.

### Supabase Auth

Authentication → URL Configuration: *Site URL* `https://davedegrado.github.io/Oasi/app/` e, tra i *Redirect URLs*,
`https://davedegrado.github.io/Oasi/app/**` (serve al link "Password dimenticata?").

### Cosa funziona e cosa no (versione collegata)

Provate con l'API e il database (in locale, con i dati dimostrativi): lettura di tutte le schermate di atleta,
insegnante e segreteria (Oasi e Studio Prova, anche con due ruoli), disdetta e annullo della disdetta, adesione a un
evento, registro presenze, scelta della palestra e link diretti.

Collegate all'API ma ancora da provare a mano: "ci sarò" dei piani a lezioni, iscrizioni con scelta del piano,
recuperi, gruppi degli eventi, sostituzioni, chiusure, piani e listino, tessera, agonismo e inviti, classi, discipline
e sale, documenti (caricamento, verifica, scadenze, download).

Non ancora collegate (messaggio "non ancora disponibile"): ritiro di una richiesta d'iscrizione, eliminazione di
classi e di documenti condivisi, restituzione manuale di una lezione, modifica dei dati anagrafici dell'associazione.
Le notifiche push arrivano solo quando saranno configurate le credenziali di Apple e Google.
