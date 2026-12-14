-- ZONES replace per-player litter spots.
-- Each player gets 2–3 personal zones within ~20 km for 7 days; 4 permanent special Al Dhafra zones.
-- cleanup_spots stays, now only for litter REPORTED by players (shown as small markers).

create table public.zones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade, -- null = special zone (everyone)
  is_special boolean not null default false,
  name_en text not null,
  name_ar text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  radius_m double precision not null check (radius_m between 100 and 5000),
  expires_at timestamptz, -- null for special zones
  created_at timestamptz not null default now(),
  check (is_special = (owner_id is null))
);
create index zones_owner_idx on public.zones (owner_id, expires_at);
alter table public.zones enable row level security;

create policy "Players see their own zones and the special zones"
  on public.zones for select to authenticated
  using (owner_id = (select auth.uid()) or is_special);

insert into public.zones (is_special, name_en, name_ar, lat, lng, radius_m) values
  (true, 'Liwa Oasis',      'واحة ليوا',    23.1330, 53.7830, 2500),
  (true, 'Tal Moreeb Dune', 'تل مرعب',      22.9800, 54.0600, 2500),
  (true, 'Al Mirfa Beach',  'شاطئ المرفأ',  24.1210, 53.4440, 2500),
  (true, 'Ruwais Shore',    'شاطئ الرويس',  24.1100, 52.7300, 2500);

-- Saves this week's zones for the player. The phone proposes positions (it skips sea
-- with the phone's own map lookup); the server checks them, names them and stores them.
-- If the player already has active zones, nothing new is created.
create function public.create_my_zones(p_lat double precision, p_lng double precision, p_zones jsonb)
returns setof public.zones
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  z jsonb;
  zlat double precision;
  zlng double precision;
  made int := 0;
  names text[][] := array[
    ['Ghaf', 'الغاف'], ['Sidr', 'السدر'], ['Samr', 'السمر'], ['Falcon', 'الصقر'],
    ['Saluki', 'السلوقي'], ['Dune', 'الكثيب'], ['Palm', 'النخيل'], ['Pearl', 'اللؤلؤ'],
    ['Mangrove', 'القرم'], ['Arfaj', 'العرفج'], ['Oasis', 'الواحة'], ['Sabkha', 'السبخة']];
  pick int;
  used int[] := '{}';
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_lat is null or p_lng is null or p_lat not between -85 and 85 or p_lng not between -180 and 180 then
    raise exception 'invalid location';
  end if;

  if exists (select 1 from public.zones where owner_id = uid and expires_at > now()) then
    return query select * from public.zones where owner_id = uid and expires_at > now();
    return;
  end if;

  for z in select * from jsonb_array_elements(coalesce(p_zones, '[]'::jsonb)) limit 3 loop
    zlat := (z ->> 'lat')::double precision;
    zlng := (z ->> 'lng')::double precision;
    continue when zlat is null or zlng is null;
    -- must be within ~25 km of the player
    continue when abs(zlat - p_lat) * 111320 > 25000
               or abs(zlng - p_lng) * 111320 * greatest(cos(radians(p_lat)), 0.2) > 25000;
    loop
      pick := 1 + floor(random() * array_length(names, 1))::int;
      exit when not pick = any (used);
    end loop;
    used := used || pick;
    insert into public.zones (owner_id, name_en, name_ar, lat, lng, radius_m, expires_at)
    values (uid, names[pick][1] || ' Zone', 'منطقة ' || names[pick][2], zlat, zlng,
            750 + random() * 250, now() + interval '7 days');
    made := made + 1;
  end loop;

  if made = 0 then raise exception 'no valid zone positions'; end if;
  return query select * from public.zones where owner_id = uid and expires_at > now();
end;
$$;
revoke execute on function public.create_my_zones(double precision, double precision, jsonb) from public, anon;
grant execute on function public.create_my_zones(double precision, double precision, jsonb) to authenticated;

-- The old per-player spot generator is no longer used.
drop function public.ensure_my_spots(double precision, double precision);

-- Cleanups no longer need a spot; they record which zone (if any) and the reward tier.
alter table public.cleanups alter column spot_id drop not null;
alter table public.cleanups add column zone_id uuid references public.zones (id) on delete set null;
alter table public.cleanups add column reward_tier text not null default 'normal'
  check (reward_tier in ('normal', 'zone', 'special'));

-- Animals can come from a cleanup or a litter report.
alter table public.rescued_animals add column source text not null default 'cleanup'
  check (source in ('cleanup', 'report'));
alter table public.rescued_animals add column zone_id uuid references public.zones (id) on delete set null;
