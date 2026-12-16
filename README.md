# Taula d'inversions

App personal per seguir les teves inversions des del mòbil i l'ordinador: patrimoni, cartera d'accions, pla de compres per trams, notícies i empreses en seguiment. Està en català i és de codi obert.

Claude hi llegeix i hi escriu a través d'un servidor MCP propi (`/cartera`, `/noticies-borsa`, `/analitza-empresa`), fent servir la teva subscripció de Claude: l'app no crida mai l'API d'Anthropic.

> **No és assessorament financer.** És una eina per entendre la teva situació. No recomana comprar ni vendre, i ningú pot saber per endavant què pujarà.

<p>
  <img src="docs/screenshots/mobil-inici.png" width="200" alt="Inici: patrimoni, proper tram i guanys">
  <img src="docs/screenshots/mobil-cartera.png" width="200" alt="Cartera: posicions per tipus">
  <img src="docs/screenshots/mobil-noticies.png" width="200" alt="Notícies amb impacte, rumors i fonts">
  <img src="docs/screenshots/mobil-seguiment.png" width="200" alt="Seguiment: preus de les empreses que segueixes">
</p>
<img src="docs/screenshots/ordinador-inici.png" width="820" alt="Inici a l'ordinador">

Les captures fan servir dades d'exemple.

## Què fa

- **Inici**: patrimoni total, gràfic (les aportacions no compten com a guany), alertes (pes màxim, tot en un sol tema, dades de més de 30 dies, efectiu insuficient per al pla), objectiu i properes dates.
- **Cartera**: posicions amb guany o pèrdua, pes i data i font de cada preu.
- **Compres i Pla**: registrar compres (resta l'efectiu i marca el tram com a fet) i gestionar trams pendents.
- **Capital nou**: simula com repartir diners nous segons les teves regles. És una simulació, no una recomanació.
- **Notícies i Seguiment**: notícies amb font i enllaç, rumors marcats, empreses que segueixes amb el seu gràfic.
- **Anàlisis**: fitxes d'empreses fetes amb Claude, amb puntuació per criteris i avís de conflicte d'interessos quan es parla d'Anthropic.
- **Preus sense Claude** (opcional): amb una clau gratuïta de [Finnhub](https://finnhub.io), preus de les accions dels EUA cada minut amb la borsa oberta, en euros amb el canvi del BCE. La clau es queda al dispositiu.
- **Còpia de seguretat** en JSON, validada abans d'importar.
- Sincronització en temps real entre dispositius, funciona sense connexió amb l'última còpia i té mode fosc.

## Com està fet

| Part | Tecnologia | Carpeta |
|---|---|---|
| App (PWA) | Vite, React, TypeScript | `app/` |
| Tipus, càlculs i dades | zod, `DataStore` en memòria i Supabase | `shared/` |
| Dades | Supabase (Postgres amb Row Level Security), una taula `docs` | `supabase/migrations/` |
| Servidor MCP | Cloudflare Workers amb OAuth 2.1 (també en local per stdio) | `mcp/` |
| Skills de Claude | `/cartera`, `/noticies-borsa`, `/analitza-empresa` | `skills/` |
| Android | Capacitor | `app/android/` |
| Escriptori | Tauri | `app/src-tauri/` |

Tot funciona amb els plans gratuïts de Supabase, Cloudflare i GitHub Pages.

## Posar-la en marxa

Cal Node 22 o més nou.

1. **Supabase**: crea un projecte, executa els fitxers `0001_init.sql` i `0004_open_kinds.sql` de `supabase/migrations/` (el 0004 ja inclou el 0002 i el 0003) a l'editor SQL i crea el teu usuari a *Authentication › Users*. A *Authentication › Sign In / Providers*, desactiva **Allow new users to sign up**, perquè ningú més pugui crear-se un compte al teu projecte.
2. **Variables**: copia `.env.example` a `.env` i omple-ho. El `.env` no es puja mai al repositori.
3. **Instal·la**: `npm install`.
4. **Dades inicials** (opcional): copia `shared/src/seed.example.json` a `shared/data/seed.local.json`, posa-hi les teves dades i executa `npm run import-seed`. Aquesta carpeta està ignorada pel git.
5. **App**: `npm run dev` i obre http://localhost:5173. Per veure-la amb dades d'exemple sense entrar: http://localhost:5173/?demo.
6. **Claude** (opcional): publica el servidor MCP seguint [mcp/README.md](mcp/README.md) i puja les skills seguint [skills/README.md](skills/README.md). Si fas un fork, canvia l'`id` del KV a `mcp/wrangler.jsonc` pel teu.

## Instal·lar-la

- **Web (PWA)**: cada push a `main` la publica a GitHub Pages amb [.github/workflows/pages.yml](.github/workflows/pages.yml). Cal definir `VITE_SUPABASE_URL` i `VITE_SUPABASE_ANON_KEY` a *Settings › Secrets and variables › Actions › Variables* (són públiques per disseny: les dades les protegeix el RLS) i triar *GitHub Actions* com a font a *Settings › Pages*.
  - **iPhone**: obre-la amb Safari › Compartir › Afegeix a la pantalla d'inici.
  - **Android**: Chrome › Instal·la l'app.
- **APK d'Android**: `npm run apk -w app` amb el JDK 21 (el d'Android Studio serveix: `export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"`). Surt a `app/android/app/build/outputs/apk/debug/app-debug.apk`.
- **Escriptori (macOS)**: `npm run desktop -w app` amb Rust instal·lat. Surt a `app/src-tauri/target/release/bundle/`.

## Desenvolupament

```sh
npm test            # càlculs, importació, preus i eines del servidor MCP
npm run typecheck
npm run build
```

## Seguretat

- Cap clau al codi: tot va a `.env` (local), als secrets de Cloudflare o, la de Finnhub, al dispositiu.
- Supabase amb Row Level Security: cada usuari només veu les seves files.
- El servidor MCP demana inici de sessió (OAuth 2.1) i només l'usuari configurat el pot autoritzar.
- El contingut que porta Claude es desa com a text i es mostra escapat; els enllaços només poden ser `http(s)`.

## Llicència

[MIT](LICENSE).
