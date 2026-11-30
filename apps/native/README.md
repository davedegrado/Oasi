# App iOS e Android (Capacitor)

L'app per gli store è **la Web App impacchettata con Capacitor**: stesse schermate, stesse regole,
stesso backend (API su Railway, database e storage su Supabase). Ogni miglioramento della Web App
arriva anche nelle app alla build successiva.

## Due tipi di app, un solo codice

Apple (App Review Guidelines **4.2.6**) rifiuta le app nate da un modello se le pubblica chi fornisce
il modello per conto dei clienti, e (**4.3**) considera spam più app quasi uguali pubblicate dallo
stesso account. Le strade ammesse, entrambe supportate:

| Variante | Chi la pubblica | Cosa vede l'utente | Come l'API riconosce la palestra |
| --- | --- | --- | --- |
| **Con il marchio della palestra** (`kind: "branded"`, es. `flavors/oasi.json`) | **La palestra**, con il **proprio** account Apple Developer e Google Play. DY DYNAMITE prepara e carica le build come membro del suo team | Nome, icona, colori e dati della sua palestra | `X-Oasi-App: it.oasimetropolitana.app` → `platform.native_apps` (`kind = 'branded'`) |
| **DY DYNAMITE** (`kind: "picker"`, `flavors/dydynamite.json`) | DY DYNAMITE, con il proprio account | "Trova la tua palestra", poi marchio e dati della palestra scelta; "Cambia palestra" dal menu | `X-Oasi-App: it.dydynamite.app` + `X-Oasi-Tenant: <slug>`, solo per le palestre con `listed_in_app = true` |

Un'app con marchio non può essere dirottata su un'altra palestra (`X-Oasi-Tenant` viene ignorato),
e in ogni caso ogni API verifica che l'utente appartenga alla palestra.

### Per non essere bloccati

- **Account**: ogni app con marchio va pubblicata dall'account della palestra (ente giuridico,
  99 €/anno su Apple, con numero D-U-N-S; 25 $ una tantum su Google). Mai dall'account DY DYNAMITE.
- **Non un sito impacchettato** (4.2): l'app ha funzioni da app (accesso, notifiche push, apertura
  dei contenuti dalla notifica, tasto indietro di Android, barra di stato e splash nativi). Prima della
  revisione conviene che le push siano attive (servono i certificati di Apple e il progetto Firebase).
- **Scheda dello store diversa per ogni palestra**: nome, descrizione, screenshot e contatti propri.
- **Account di prova per la revisione** di Apple, con dati realistici.
- **Privacy**: informativa della palestra e "Privacy nutrition label" compilata.

## Aggiungere una palestra (app con marchio)

1. In `flavors/` copia `oasi.json` in `<palestra>.json`: `appId` (es. `it.nomepalestra.app`), `appName`,
   `tenantSlug`, logo (`icon`, PNG quadrato almeno 1024×1024) e colori di icona e splash.
2. Nel database registra l'app: `insert into platform.native_apps (tenant_id, platform, bundle_id, kind) values (<tenant>, 'ios', 'it.nomepalestra.app', 'branded')`.
3. `npm run build -- <palestra>`, poi apri il progetto e pubblica dall'account della palestra.

Per far comparire una palestra nell'app DY DYNAMITE: `update platform.tenants set listed_in_app = true, city = '…' where slug = '…'`.

## Build

Requisiti: **Node 24** (Capacitor 9), Android Studio per Android, Xcode su Mac per iOS.

```bash
cd apps/native
npm install
npm run build:oasi            # oppure: npm run build:dydynamite
npm run open:android          # Android Studio → Run / Build → Generate Signed Bundle
npm run open:ios              # Xcode → Product → Archive
```

Lo script (`scripts/build.mjs`):
1. costruisce la Web App per la variante (`apps/web`, modalità `native`: file locali, nessun service worker);
2. scrive `capacitor.config.json`;
3. rigenera i progetti `ios/` e `android/` quando cambia variante (l'identificativo dell'app è scritto nei progetti nativi);
4. genera icone e splash dal logo;
5. esegue `cap sync`.

`www/`, `ios/`, `android/`, `resources/` e `capacitor.config.json` sono **generati**: non si modificano
a mano e non sono nel repository.

Con il backend reale: `VITE_DATA_SOURCE=api VITE_API_URL=https://… npm run build:oasi`.
Senza, l'app usa i dati dimostrativi (come la demo web).

## Stato

- Pronto: varianti, script, progetti iOS e Android generati, schermata di scelta della palestra,
  barra di stato, splash, tasto indietro, registrazione del telefono per le push
  (`POST /v1/notifications/devices`), API che riconoscono le app (test inclusi).
- Da fare: invio delle push dal server (credenziali APNs/FCM), collegamento della Web App all'API
  con l'accesso reale, build firmate e pubblicazione negli store.
