# Ambienti di NekoAir

| | Demo | Prova (staging) | Produzione |
| --- | --- | --- | --- |
| Web App | https://davedegrado.github.io/Oasi/ (dati dimostrativi nel browser) | `…/Oasi/app/` su GitHub Pages (in preparazione) | da definire (dominio nekoair.com) |
| Database, accesso, file | — | Supabase `nekoair-staging` (organizzazione gratuita "Haineko") | Supabase, organizzazione Pro di Haineko |
| API | — | Railway (in preparazione) | Railway |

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
