-- Phase 2: sales, dividends and fund contributions live in the new kind 'movements'. Safe to run more than once.
alter table public.docs drop constraint if exists docs_kind_check;
alter table public.docs add constraint docs_kind_check
  check (kind in ('accounts','purchases','movements','prices','history','plan','watch',
                  'analyses','opportunities','discarded','news','config'));
