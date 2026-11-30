# Oasi · app mobile (React Native)

App iOS e Android di Oasi Metropolitana, scritta con **Expo (SDK 58) e Expo Router**.
Usa **lo stesso backend della Web App**: le API ASP.NET Core (ospitate ad esempio su Railway),
il database e lo storage su Supabase, l'accesso con Supabase Auth.

```
App mobile (Expo)  ──HTTPS──▶  API /v1 (Railway)  ──▶  Postgres + Storage (Supabase)
       │                          ▲
       └── Supabase Auth ─────────┘  token JWT verificato dall'API
```

## Due modalità

| Modalità | Quando | Dati |
| --- | --- | --- |
| **API** | `EXPO_PUBLIC_API_URL` e le chiavi di Supabase sono impostate | Quelli della palestra: accesso con email e password |
| **Demo** | Sempre disponibile dalla schermata di accesso | Gli stessi della demo web, salvati sul telefono |

In modalità API ogni richiesta porta:
- `Authorization: Bearer <token di Supabase>`: chi è l'utente;
- `X-Oasi-App: it.oasimetropolitana.app`: quale palestra (l'app non ha un dominio). L'API lo cerca in `platform.native_apps`, registrato nel seed di Oasi.

## Codice condiviso con la Web App

Tipi, dati dimostrativi, regole (piani, "ci sarò", recuperi, eventi) e repository della demo **non sono copiati**: Metro li legge da `../web/src` (`metro.config.js`, alias `@core/*`).
Due moduli della Web App dipendono dal browser o da Vite e qui sono sostituiti (`src/shims`).
Su iOS e Android il `localStorage` della demo è sostituito da una memoria salvata in AsyncStorage (`src/data/storage.ts`).

Le schermate parlano solo con l'interfaccia `Backend` (`src/data/types.ts`), con due implementazioni:
- `DemoBackend` (`src/data/demo.ts`): repository e regole della Web App;
- `ApiBackend` (`src/data/api.ts`): le API `/v1`.

## Cosa fa questa prima versione

- **Accesso**: email e password (Supabase) oppure profili dimostrativi.
- **Atleta**: prossima lezione con "Disdici" o "Ci sarò" secondo il piano; lezione non disponibile con piano scaduto o lezioni finite; promemoria del prossimo evento con i propri gruppi e le canzoni; elenco delle lezioni; eventi con adesione; piani nel profilo.
- **Insegnante**: le proprie lezioni (anche le sostituzioni) e il registro delle presenze, con disdette, recuperi e "ci sarò".
- **Amministrazione**: panoramica (atleti, corsi, richieste, piani in scadenza, documenti, eventi) e richieste di iscrizione con il piano scelto, da accettare o rifiutare.

Non ancora nell'app: caricamento dei documenti, scelta del piano e iscrizione ai corsi, recuperi, archivio figure e progressi, gestione (piani, classi, eventi, impostazioni), notifiche push.

## Avvio

```bash
cd apps/mobile
npm install
cp .env.example .env.local   # facoltativo: senza, parte in modalità demo
npx expo start               # poi "a" (Android), "i" (iOS) o l'app Expo Go
```

Verifiche: `npm run typecheck`, `npm run export:android`, `npm run export:web`.

Per pubblicare negli store servono gli account sviluppatore (Apple, Google) e una build con EAS (`eas build`).
