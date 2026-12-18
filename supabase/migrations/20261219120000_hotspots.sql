-- HOTSPOTS replace the weekly zones (same `zones` table, so older app versions keep working).
--  - Personal: every player has exactly 3, 2–3 km away in different directions, ~500 m wide,
--    each moving every 2–3 hours. Made by the `hotspots` Edge Function (it checks for water).
--  - Al Dhafra specials: 3 places from a pool of real Al Dhafra locations, the same for everyone,
--    rotating every 3 days. Rows in `zones` with is_special = true and expires_at = rotation end.

-- Pool of real places (coordinates from OpenStreetMap place labels, on land).
create table public.special_places (
  id smallint primary key,
  name_en text not null,
  name_ar text not null,
  lat double precision not null,
  lng double precision not null,
  radius_m double precision not null check (radius_m between 500 and 1500)
);
alter table public.special_places enable row level security; -- server only (no policies)

insert into public.special_places (id, name_en, name_ar, lat, lng, radius_m) values
  (1, 'Liwa Oasis',          'واحة ليوا',        23.1359, 53.7881, 1200),
  (2, 'Tal Moreeb Dune',     'تل مرعب',          22.9805, 53.7866, 1200),
  (3, 'Al Mirfa Beach',      'شاطئ المرفأ',      24.0961, 53.4870, 1100),
  (4, 'Ruwais Shore',        'شاطئ الرويس',      24.0859, 52.7208, 1100),
  (5, 'Madinat Zayed',       'مدينة زايد',       23.6515, 53.7019, 1200),
  (6, 'Ghayathi',            'غياثي',            23.8789, 52.7701, 1200),
  (7, 'Mezaira''a',          'مزيرعة',           23.0974, 53.7794, 1000),
  (8, 'Sila Beach',          'شاطئ السلع',       24.0650, 51.7623, 1100),
  (9, 'Hameem Dunes',        'كثبان حميم',       22.9488, 54.2812, 1200),
  (10, 'Jebel Dhanna Shore', 'شاطئ جبل الظنة',  24.1555, 52.5986, 1000);

-- When the current set of specials started and when it rotates next (one row).
create table public.special_rotation (
  id smallint primary key default 1 check (id = 1),
  rotated_at timestamptz not null,
  rotates_at timestamptz not null
);
alter table public.special_rotation enable row level security; -- server only (no policies)

-- Specials are now only visible while active; the old permanent ones end now.
update public.zones set expires_at = now() where is_special and expires_at is null;
drop policy "Players see their own zones and the special zones" on public.zones;
create policy "Players see their own hotspots and the active special hotspots"
  on public.zones for select to authenticated
  using (owner_id = (select auth.uid()) or (is_special and expires_at > now()));
create index zones_special_idx on public.zones (is_special, expires_at);

-- Rotates the Al Dhafra specials when due (or right away with p_force). Same set for everyone.
-- Returns when the current set rotates.
create function public.rotate_special_hotspots(p_force boolean default false)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  rot public.special_rotation;
  next_at timestamptz;
  active_names text[];
begin
  perform pg_advisory_xact_lock(hashtext('rotate_special_hotspots'));
  select * into rot from public.special_rotation where id = 1;

  if not p_force and rot.id is not null and rot.rotates_at > now()
     and exists (select 1 from public.zones where is_special and expires_at > now()) then
    return rot.rotates_at;
  end if;

  if p_force or rot.id is null then
    next_at := now() + interval '3 days';
  else
    next_at := rot.rotates_at;
    while next_at <= now() loop
      next_at := next_at + interval '3 days';
    end loop;
  end if;

  -- The new set avoids the places that were just active.
  select coalesce(array_agg(name_en), '{}') into active_names
  from public.zones where is_special and expires_at > now() - interval '1 minute';
  update public.zones set expires_at = now() where is_special and expires_at > now();

  insert into public.zones (is_special, name_en, name_ar, lat, lng, radius_m, expires_at)
  select true, p.name_en, p.name_ar, p.lat, p.lng, p.radius_m, next_at
  from public.special_places p
  order by (p.name_en = any (active_names)), random()
  limit 3;

  insert into public.special_rotation (id, rotated_at, rotates_at) values (1, now(), next_at)
  on conflict (id) do update set rotated_at = excluded.rotated_at, rotates_at = excluded.rotates_at;
  return next_at;
end;
$$;
revoke execute on function public.rotate_special_hotspots(boolean) from public, anon, authenticated;
grant execute on function public.rotate_special_hotspots(boolean) to service_role;

-- Older app versions (before hotspots) still call this. It now makes hotspots from the
-- positions that app proposes (it checked them for land on the phone), 250 m radius,
-- each moving after 2–3 hours, and keeps the specials rotating.
create or replace function public.create_my_zones(p_lat double precision, p_lng double precision, p_zones jsonb)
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
  perform public.rotate_special_hotspots(false);

  if exists (select 1 from public.zones where owner_id = uid and expires_at > now()) then
    return query select * from public.zones where owner_id = uid and expires_at > now();
    return;
  end if;

  for z in select * from jsonb_array_elements(coalesce(p_zones, '[]'::jsonb)) limit 3 loop
    zlat := (z ->> 'lat')::double precision;
    zlng := (z ->> 'lng')::double precision;
    continue when zlat is null or zlng is null;
    continue when abs(zlat - p_lat) * 111320 > 25000
               or abs(zlng - p_lng) * 111320 * greatest(cos(radians(p_lat)), 0.2) > 25000;
    loop
      pick := 1 + floor(random() * array_length(names, 1))::int;
      exit when not pick = any (used);
    end loop;
    used := used || pick;
    insert into public.zones (owner_id, name_en, name_ar, lat, lng, radius_m, expires_at)
    values (uid, names[pick][1] || ' Hotspot', 'بقعة ' || names[pick][2], zlat, zlng,
            250, now() + interval '2 hours' + random() * interval '1 hour');
    made := made + 1;
  end loop;

  if made = 0 then raise exception 'no valid zone positions'; end if;
  return query select * from public.zones where owner_id = uid and expires_at > now();
end;
$$;

-- Start the first rotation now.
select public.rotate_special_hotspots(true);
