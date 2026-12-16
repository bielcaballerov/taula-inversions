-- Phase 3: daily closing prices of each company and index live in the new kind 'closes' (one row per ticker).
-- Includes the kinds of 0002, so running only this file after 0001 is enough. Safe to run more than once.
alter table public.docs drop constraint if exists docs_kind_check;
alter table public.docs add constraint docs_kind_check
  check (kind in ('accounts','purchases','movements','prices','history','closes','plan','watch',
                  'analyses','opportunities','discarded','news','config'));
