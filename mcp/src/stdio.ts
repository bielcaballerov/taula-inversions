// Local MCP server over stdio for Claude Code: claude mcp add inversions -- npm run -s stdio --prefix <repo>/mcp
import { createClient } from '@supabase/supabase-js';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { SupabaseStore } from '@inversions/shared';
import { createServer } from './server';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_USER_ID } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_USER_ID) {
  console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_USER_ID in .env');
  process.exit(1);
}
const store = new SupabaseStore(createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }), SUPABASE_USER_ID);
serveStdio(() => createServer(store));
