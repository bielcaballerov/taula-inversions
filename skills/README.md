# Skills de Claude

`/cartera`, `/noticies-borsa`, `/analitza-empresa` i `/resum-setmanal`. Fan servir les eines del connector **Inversions** (servidor MCP de `/mcp`) i responen sempre en català.

## Pujar-les al compte de Claude

```sh
npm run skills:zip      # crea skills/dist/<nom>.zip
```

A claude.ai: **Settings › Capabilities › Skills › Upload skill**, i puja cada zip. Si ja tens una skill amb el mateix nom (la versió antiga que feia servir el full o l'artefacte), esborra-la primer. Un cop pujades, funcionen també des de l'app del mòbil.
