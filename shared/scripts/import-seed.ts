// One-off import of your starting data into Supabase. Usage: npm run import-seed [-- --file path.json] [-- --force]
// Default file: shared/data/seed.local.json (git-ignored: your real data never goes to the repo).
// Copy shared/src/seed.example.json there and edit it.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { seedToCollections, writeCollections, SupabaseStore, type Seed } from '../src/index';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_USER_ID } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !SUPABASE_USER_ID) {
  console.error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_USER_ID in .env (see .env.example).');
  process.exit(1);
}
const i = process.argv.indexOf('--file');
const file = i > 0 ? process.argv[i + 1]! : new URL('../data/seed.local.json', import.meta.url);
let seed: unknown;
try { seed = JSON.parse(readFileSync(file, 'utf8')); } catch {
  console.error(`Can't read ${file}. Copy shared/src/seed.example.json to shared/data/seed.local.json and fill in your data.`);
  process.exit(1);
}
const today = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD, local time
const data = seedToCollections(seed as Seed, today);
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
await writeCollections(new SupabaseStore(db, SUPABASE_USER_ID), data, { force: process.argv.includes('--force') });
console.log('Imported:', Object.entries(data).map(([k, v]) => `${k} ${v?.length}`).join(', '));
