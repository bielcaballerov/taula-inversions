# Servidor MCP "inversions"

Les 12 eines del servidor (`src/ops.ts`), registrades a `src/server.ts`. Dos transports amb el mateix codi:

- **Local (stdio)**, per a Claude Code: el `.mcp.json` de l'arrel ja el defineix (`inversions-local`). Llegeix `../.env`.
- **Remot (Cloudflare Workers)**: `src/worker.ts`, HTTP streamable a `/mcp` amb OAuth 2.1. L'inici de sessió fa servir el correu i la contrasenya de Supabase, i només l'usuari `SUPABASE_USER_ID` pot autoritzar.

## Ordres

```sh
npm test -w mcp          # tests de les eines i del protocol
npm run dev -w mcp       # Worker en local a http://localhost:8787 (secrets a mcp/.dev.vars)
npm run deploy -w mcp    # publica el Worker
```

## Primer desplegament

```sh
cd mcp
npx wrangler login
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_PUBLISHABLE_KEY     # la mateixa que VITE_SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put SUPABASE_USER_ID
npx wrangler deploy                                  # crea també el KV OAUTH_KV
```

URL del connector: `https://inversions.<subdomini>.workers.dev/mcp`. A claude.ai: Ajustos › Connectors › Afegeix un connector personalitzat.
