-- Phase 4: dividends announced by each company live in the new kind 'dividends'.
-- The closed list of kinds is replaced by a simple format check, so later phases need no more migrations: the zod
-- schemas in shared/src/schemas.ts validate every row before it is written. Row Level Security does not change.
-- Running only this file after 0001 is enough (it replaces 0002 and 0003). Safe to run more than once.
alter table public.docs drop constraint if exists docs_kind_check;
alter table public.docs add constraint docs_kind_check check (kind ~ '^[a-z]{1,40}$');
