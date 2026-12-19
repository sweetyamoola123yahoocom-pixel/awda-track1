-- Undo 20261219220000_anti_cheat.sql. First redeploy verify-cleanup from the commit before the
-- anti-cheat change (it writes the new columns), then run this in the SQL editor.
drop function if exists public.similar_photo(bigint, bigint, bigint, bigint, int);
drop index if exists public.cleanups_user_passed_created_idx;
alter table public.cleanups drop column if exists lat, drop column if exists lng;
alter table public.photo_hashes
  drop column if exists phash, drop column if exists dhash, drop column if exists cphash, drop column if exists cdhash;
