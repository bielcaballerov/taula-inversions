- App en català. Codi i commits en anglès.
- Llegeix CONTEXT.md abans de cada fase. Respecta les regles de producte de la secció 2.
- Les dades viuen a Supabase amb RLS. Claude hi accedeix només a través del servidor MCP remot de /mcp (Cloudflare Workers, OAuth).
- L'app mai crida l'API d'Anthropic: Claude escriu a l'app via MCP.
- Mai cap clau d'API al codi ni al repositori. Fes servir .env.example i Ajustos.
- Disseny: segueix la secció 6. Revisa amb captures de mòbil i d'ordinador abans de donar una pantalla per acabada.
- Cada fase acaba amb tests dels càlculs (posició, G/P, pesos, simulador) i una build que funcioni.

## Estructura
- `shared/`: esquemes zod (font única dels tipus), càlculs, `DataStore` (memòria i Supabase), importació del JSON inicial. Sense pas de build: s'importa el codi TS directament.
- `app/`: PWA (Vite + React + TS).
- `mcp/`: servidor MCP (fase 2). `skills/`: skills de Claude (fase 4).
- `supabase/migrations/`: esquema i RLS. Una sola taula `docs` (user_id, kind, id, data jsonb); la validació la fan els esquemes zod.
