-- Anti-cheat for verify-cleanup (additive only: new nullable columns, an index and one function;
-- nothing existing changes, so older app versions keep working).
--  • photo_hashes gets perceptual fingerprints (pHash + dHash of the whole photo and of its centre
--    90%), so resized / re-saved / cropped / screenshotted copies of a used photo are refused.
--  • cleanups gets the place it happened (lat/lng), for "at most 3 approved cleanups within 100 m
--    in 24 h". Older rows have no place and simply don't count.

alter table public.photo_hashes
  add column if not exists phash bigint,
  add column if not exists dhash bigint,
  add column if not exists cphash bigint,
  add column if not exists cdhash bigint;

alter table public.cleanups
  add column if not exists lat double precision,
  add column if not exists lng double precision;

create index if not exists cleanups_user_passed_created_idx
  on public.cleanups (user_id, created_at)
  where status = 'passed';

-- First earlier photo (by any player) that is near-identical: BOTH 64-bit hashes differ in at most
-- p_max bits, comparing whole-vs-whole, earlier-centre-vs-new-whole and earlier-whole-vs-new-centre.
create or replace function public.similar_photo(p_phash bigint, p_dhash bigint, p_cphash bigint, p_cdhash bigint, p_max int)
returns text language sql stable security definer set search_path = '' as $$
  select h.hash
  from public.photo_hashes h
  where h.phash is not null
    and (
      (bit_count((h.phash # p_phash)::bit(64)) <= p_max and bit_count((h.dhash # p_dhash)::bit(64)) <= p_max)
      or (bit_count((h.cphash # p_phash)::bit(64)) <= p_max and bit_count((h.cdhash # p_dhash)::bit(64)) <= p_max)
      or (bit_count((h.phash # p_cphash)::bit(64)) <= p_max and bit_count((h.dhash # p_cdhash)::bit(64)) <= p_max)
    )
  limit 1;
$$;
revoke all on function public.similar_photo(bigint, bigint, bigint, bigint, int) from public, anon, authenticated;
grant execute on function public.similar_photo(bigint, bigint, bigint, bigint, int) to service_role;
