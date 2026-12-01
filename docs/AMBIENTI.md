# Ambienti di NekoAir

| | Demo | Prova (staging) | Produzione |
| --- | --- | --- | --- |
| Web App | https://davedegrado.github.io/Oasi/ (dati dimostrativi nel browser) | `…/Oasi/app/` su GitHub Pages (in preparazione) | da definire (dominio nekoair.com) |
| Database, accesso, file | — | Supabase `nekoair-staging` (organizzazione gratuita "Haineko") | Supabase, organizzazione Pro di Haineko |
| API | — | Railway (`apps/api`, Dockerfile) | Railway |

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

   L'host del Session pooler è nella stringa `STAGING_DATABASE_URL`, dopo la `@` e prima di `:5432`
   (es. `aws-1-eu-central-1.pooler.supabase.com`). L'utente è `oasi_api.<id progetto>`: l'API usa il
   ruolo senza privilegi, mai `postgres`.
4. **Settings** → **Networking** → **Generate Domain**: indirizzo pubblico tipo `https://….up.railway.app`.
5. Prova: `https://….up.railway.app/health` risponde `{"status":"ok"}`.

Il bucket privato `oasi-private` lo crea il workflow del database (rilanciarlo una volta se il progetto
era già stato preparato prima di questa modifica).
