-- Dhafra Guardians — tester version database.
-- Every table has Row Level Security ON. Players can only read their own data
-- (plus public spots). Anything that decides rewards is written by Edge Functions
-- using the server-only service role, never directly by the app.

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "Signed-in players can see guardian names"
  on public.profiles for select to authenticated using (true);
create policy "Players can rename themselves"
  on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Create a profile automatically when someone signs up.
create function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), 'Guardian'), 40)
  );
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- ───────────────────────── cleanup_spots ─────────────────────────
-- type:     camp | shore | reported   (what the pin looks like)
-- habitat:  camp | shore              (which animals can be rescued there)
-- owner_id: set = a personal spot only that player sees; null = public (bonus or reported)
create table public.cleanup_spots (
  id uuid primary key default gen_random_uuid(),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  type text not null check (type in ('camp', 'shore', 'reported')),
  habitat text not null default 'camp' check (habitat in ('camp', 'shore')),
  status text not null default 'active' check (status in ('active', 'cleaned', 'rejected')),
  is_bonus boolean not null default false,
  name_en text,
  name_ar text,
  owner_id uuid references auth.users (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  report_photo_path text,
  cleaned_by uuid references auth.users (id) on delete set null,
  cleaned_at timestamptz,
  created_at timestamptz not null default now()
);
create index cleanup_spots_owner_idx on public.cleanup_spots (owner_id, status);
create index cleanup_spots_public_idx on public.cleanup_spots (status) where owner_id is null;
alter table public.cleanup_spots enable row level security;

create policy "Players see their own spots and public active spots"
  on public.cleanup_spots for select to authenticated
  using (owner_id = (select auth.uid()) or (owner_id is null and status = 'active'));
-- No insert/update/delete policies: spots are created by ensure_my_spots() and Edge Functions.

-- Fixed Al Dhafra spots: public, with a rare-animal bonus.
insert into public.cleanup_spots (lat, lng, type, habitat, is_bonus, name_en, name_ar) values
  (23.1330, 53.7830, 'camp',  'camp',  true, 'Liwa Oasis',      'واحة ليوا'),
  (22.9800, 54.0600, 'camp',  'camp',  true, 'Tal Moreeb Dune', 'تل مرعب'),
  (24.1210, 53.4440, 'shore', 'shore', true, 'Al Mirfa Beach',  'شاطئ المرفأ'),
  (24.1100, 52.7300, 'shore', 'shore', true, 'Ruwais Shore',    'شاطئ الرويس');

-- Places 5–8 personal litter spots within ~60–760 m of the player,
-- topping up only if they have fewer than that within ~2 km.
create function public.ensure_my_spots(p_lat double precision, p_lng double precision)
returns setof public.cleanup_spots
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  lng_scale double precision;
  have int;
  want int := 5 + floor(random() * 4)::int;
  ang double precision;
  dist double precision;
  kind text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_lat is null or p_lng is null or p_lat not between -85 and 85 or p_lng not between -180 and 180 then
    raise exception 'invalid location';
  end if;
  lng_scale := 111320.0 * greatest(cos(radians(p_lat)), 0.2);

  select count(*) into have from public.cleanup_spots s
  where s.owner_id = uid and s.status = 'active'
    and abs(s.lat - p_lat) < 0.02 and abs(s.lng - p_lng) * lng_scale < 2200;

  for i in 1 .. greatest(want - have, 0) loop
    ang  := random() * 2 * pi();
    dist := 60 + random() * 700;
    kind := case when random() < 0.6 then 'camp' else 'shore' end;
    insert into public.cleanup_spots (lat, lng, type, habitat, owner_id, created_by)
    values (p_lat + dist * cos(ang) / 111320.0, p_lng + dist * sin(ang) / lng_scale, kind, kind, uid, uid);
  end loop;

  return query
    select * from public.cleanup_spots s
    where s.status = 'active' and (s.owner_id = uid or s.owner_id is null);
end;
$$;
revoke execute on function public.ensure_my_spots(double precision, double precision) from public, anon;
grant execute on function public.ensure_my_spots(double precision, double precision) to authenticated;

-- ───────────────────────── cleanups ─────────────────────────
create table public.cleanups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  spot_id uuid not null references public.cleanup_spots (id) on delete cascade,
  before_path text not null,
  after_path text not null,
  before_taken_at timestamptz,
  after_taken_at timestamptz,
  distance_m double precision,
  test_mode boolean not null default false,
  ai_result jsonb,
  status text not null default 'pending' check (status in ('pending', 'passed', 'failed')),
  reason_en text,
  reason_ar text,
  created_at timestamptz not null default now()
);
create index cleanups_user_idx on public.cleanups (user_id, created_at desc);
alter table public.cleanups enable row level security;

create policy "Players see their own cleanups"
  on public.cleanups for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────── photo_hashes ─────────────────────────
-- Fingerprints of every accepted photo, to catch the same photo being reused.
-- Server-only: RLS on with no policies, so the app can't read or write it.
create table public.photo_hashes (
  hash text primary key,
  user_id uuid references auth.users (id) on delete set null,
  photo_path text not null,
  created_at timestamptz not null default now()
);
alter table public.photo_hashes enable row level security;

-- ───────────────────────── rescued_animals ─────────────────────────
create table public.rescued_animals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  species text not null check (species in (
    'arabian_oryx', 'houbara_bustard', 'sand_gazelle', 'arabian_red_fox', 'dhub_lizard',
    'green_sea_turtle', 'greater_flamingo', 'ghost_crab')),
  rarity text not null check (rarity in ('common', 'rare', 'legendary')),
  cleanup_id uuid references public.cleanups (id) on delete set null,
  spot_id uuid references public.cleanup_spots (id) on delete set null,
  created_at timestamptz not null default now()
);
create index rescued_animals_user_idx on public.rescued_animals (user_id, created_at desc);
alter table public.rescued_animals enable row level security;

create policy "Players see their own rescued animals"
  on public.rescued_animals for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────── feedback ─────────────────────────
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  message text check (char_length(message) <= 2000),
  platform text,
  app_version text,
  language text,
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;

create policy "Players can send feedback as themselves"
  on public.feedback for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Players see their own feedback"
  on public.feedback for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────── private photo bucket ─────────────────────────
-- Photos live under "<user id>/..." . Players may upload into their own folder
-- and view their own photos. No update/delete, so a photo can't be swapped after checking.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 6291456, array['image/jpeg']);

create policy "Players upload photos into their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Players view their own photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
