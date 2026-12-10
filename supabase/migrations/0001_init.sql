-- One generic table: each row is one entity of the data model (CONTEXT.md §4), validated by the zod
-- schemas in shared/src/schemas.ts before it is written. `kind` = collection, `id` = natural key (shared keyOf).
create table public.docs (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('accounts','purchases','prices','history','plan','watch',
                                                  'analyses','opportunities','discarded','news','config')),
  id         text        not null check (length(id) between 1 and 200),
  data       jsonb       not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

-- Each user only sees and writes their own rows. The MCP worker uses the service-role key (bypasses RLS)
-- and always filters by user_id itself.
alter table public.docs enable row level security;

create policy "docs: own rows" on public.docs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Live sync for the PWA.
alter publication supabase_realtime add table public.docs;
