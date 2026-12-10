// Remote MCP server on Cloudflare Workers: OAuth 2.1 (one Worker = authorization server + resource) in front of
// the same tools as stdio. Sign-in uses the owner's Supabase email + password; only SUPABASE_USER_ID may authorize.
import { OAuthProvider, AuthorizationError, CimdFetchError, type ConsentDescription, type OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { createClient } from '@supabase/supabase-js';
import { SupabaseStore } from '@inversions/shared';
import { createServer } from './server';

interface Env {
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_USER_ID: string;
}
type Props = { userId: string };

const SCOPES = ['mcp'];

const api = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    // Defense in depth: tokens are only issued to this user, but never serve anyone else's data.
    if ((ctx.props as Props | undefined)?.userId !== env.SUPABASE_USER_ID) return new Response('Forbidden', { status: 403 });
    const db = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
    const store = new SupabaseStore(db, env.SUPABASE_USER_ID);
    return createMcpHandler(() => createServer(store)).fetch(request);
  },
};

const escape = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const html = (body: string, headers = new Headers(), status = 200) => {
  headers.set('Content-Type', 'text/html; charset=utf-8');
  return new Response(`<!doctype html><html lang="ca"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Taula d'inversions</title><style>body{font:16px system-ui,sans-serif;color:#14171a;max-width:420px;margin:48px auto;padding:0 20px}
p{color:#5b6168}input{display:block;width:100%;box-sizing:border-box;font:inherit;padding:12px;margin:6px 0 14px;border:1px solid #d6d9dc;border-radius:10px}
button{font:inherit;padding:12px 18px;border-radius:999px;border:1px solid #14171a;background:#fff;min-height:44px}
button[value=approve]{background:#14171a;color:#fff}.err{color:#c43b26}.warn{color:#a35a00}</style>${body}</html>`, { status, headers });
};

function consentPage(d: ConsentDescription, handle: string, error = '') {
  const origin = d.clientDomain ? `publicada per <strong>${escape(d.clientDomain)}</strong>` : 'que s\'ha registrat sola (el nom no està verificat)';
  return `<h1>Connectar ${escape(d.clientName)}</h1>
<p>Una aplicació ${origin} vol llegir i escriure a la teva taula d'inversions. L'accés s'enviarà a <strong>${escape(d.redirectHost)}</strong>.</p>
${d.redirectIsLoopback ? '<p class="warn">L\'accés va a una aplicació d\'aquest ordinador. Continua només si acabes d\'iniciar la connexió des d\'allà.</p>' : ''}
${error ? `<p class="err" role="alert">${escape(error)}</p>` : ''}
<form method="post">
<input type="hidden" name="handle" value="${escape(handle)}">
<label>Correu<input name="email" type="email" autocomplete="username" required></label>
<label>Contrasenya<input name="password" type="password" autocomplete="current-password" required></label>
<button name="decision" value="approve">Permetre</button> <button name="decision" value="deny" formnovalidate>No permetre</button>
</form>`;
}

/** Checks the credentials with Supabase Auth and returns the user id, or null. */
async function signIn(env: Env, email: string, password: string): Promise<string | null> {
  const r = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!r.ok) return null;
  const body = (await r.json()) as { user?: { id?: string } };
  return body.user?.id ?? null;
}

const authorizePage = {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);
    if (url.pathname !== '/authorize') return new Response("Taula d'inversions: servidor MCP. Connecta-hi a /mcp.", { status: url.pathname === '/' ? 200 : 404 });
    const oauth = env.OAUTH_PROVIDER;
    try {
      if (request.method === 'GET') {
        const req = await oauth.parseAuthRequest(request);
        const details = await oauth.describeConsent(req);
        const consent = await oauth.beginConsent(req);
        return html(consentPage(details, consent.handle), consent.headers);
      }
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });

      const form = await request.formData();
      const handle = String(form.get('handle') ?? '');
      if (form.get('decision') !== 'approve') {
        const denied = await oauth.denyConsent(request, handle);
        return new Response(null, { status: 302, headers: denied.headers });
      }
      const userId = await signIn(env, String(form.get('email') ?? ''), String(form.get('password') ?? ''));
      if (!userId || userId !== env.SUPABASE_USER_ID) {
        // The handle is still unused, so the same page can be shown again.
        return html(`<h1>No s'ha pogut entrar</h1><p class="err" role="alert">Correu o contrasenya incorrectes, o aquest compte no té accés.</p><p>Torna enrere i prova-ho de nou.</p>`, new Headers(), 401);
      }
      const approved = await oauth.approveConsent(request, handle, { scope: SCOPES });
      const { redirectTo } = await oauth.completeAuthorization({
        request: approved.request,
        userId,
        metadata: {},
        scope: approved.request.scope,
        props: { userId } satisfies Props,
      });
      approved.headers.set('Location', redirectTo);
      return new Response(null, { status: 302, headers: approved.headers });
    } catch (error) {
      if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
      if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
        const message = error instanceof AuthorizationError ? error.description : "No s'ha pogut verificar l'aplicació.";
        return html(`<h1>Error</h1><p class="err">${escape(message ?? 'Error')}</p><p>Torna a iniciar la connexió des de Claude.</p>`, new Headers(), 400);
      }
      throw error;
    }
  },
};

let provider: OAuthProvider<Env> | undefined;

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    // Built on first request so the resource URL follows the deployed origin (workers.dev or a custom domain).
    const origin = new URL(request.url).origin;
    provider ??= new OAuthProvider<Env>({
      apiRoute: '/mcp',
      apiHandler: api,
      defaultHandler: authorizePage,
      authorizeEndpoint: '/authorize',
      tokenEndpoint: '/oauth/token',
      clientRegistrationEndpoint: '/oauth/register',
      clientIdMetadataDocumentEnabled: true,
      scopesSupported: SCOPES,
      requiredScopes: SCOPES,
      resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
    });
    return provider.fetch(request, env, ctx);
  },
};
