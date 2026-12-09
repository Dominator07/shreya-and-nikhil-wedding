-- Guest stay lookup and organiser-managed Guest Guide amenities.
create table if not exists public.guest_accommodations (
  guest_id uuid primary key references public.guest_list(id) on delete cascade,
  property_type text not null check (property_type in ('main_hotel', 'villa')),
  property_name text not null check (char_length(btrim(property_name)) between 2 and 120),
  room_number text,
  updated_at timestamptz not null default now(),
  constraint guest_accommodation_room_matches_property check (
    (property_type = 'main_hotel' and room_number is not null and char_length(btrim(room_number)) between 1 and 20)
    or (property_type = 'villa' and room_number is null)
  )
);

create index if not exists guest_accommodations_property_idx
  on public.guest_accommodations (property_name, room_number);
alter table public.guest_accommodations enable row level security;
revoke all on table public.guest_accommodations from anon, authenticated;
grant select, insert, update, delete on table public.guest_accommodations to authenticated;
drop policy if exists "Wedding admin may manage guest accommodations" on public.guest_accommodations;
create policy "Wedding admin may manage guest accommodations"
  on public.guest_accommodations for all to authenticated
  using (public.is_wedding_admin())
  with check (public.is_wedding_admin());

create or replace function public.get_guest_accommodation(p_first_name text, p_last_name text)
returns table (
  guest_id uuid,
  display_name text,
  property_type text,
  property_name text,
  room_number text
)
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select guest.id, btrim(guest.display_name), stay.property_type, stay.property_name, stay.room_number
  from public.guest_list as guest
  join public.guest_accommodations as stay on stay.guest_id = guest.id
  where lower(btrim(guest.first_name)) = lower(btrim(coalesce(p_first_name, '')))
    and lower(btrim(coalesce(guest.last_name, ''))) = lower(btrim(coalesce(p_last_name, '')))
  limit 1
$$;
revoke all on function public.get_guest_accommodation(text, text) from public;
grant execute on function public.get_guest_accommodation(text, text) to anon, authenticated;

create or replace function public.search_guest_accommodations(p_query text)
returns table (
  guest_id uuid,
  display_name text,
  property_type text,
  property_name text,
  room_number text
)
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select guest.id, btrim(guest.display_name), stay.property_type, stay.property_name, stay.room_number
  from public.guest_list as guest
  join public.guest_accommodations as stay on stay.guest_id = guest.id
  where char_length(btrim(coalesce(p_query, ''))) between 2 and 80
    and position(lower(btrim(p_query)) in lower(guest.display_name)) > 0
  order by guest.display_name
  limit 12
$$;
revoke all on function public.search_guest_accommodations(text) from public;
grant execute on function public.search_guest_accommodations(text) to anon, authenticated;

create table if not exists public.guest_amenities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(btrim(name)) between 2 and 100),
  location text not null check (char_length(btrim(location)) between 2 and 180),
  timing text not null check (char_length(btrim(timing)) between 2 and 180),
  note text check (note is null or char_length(btrim(note)) <= 500),
  is_active boolean not null default true,
  show_in_updates boolean not null default false,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists guest_amenities_order_idx
  on public.guest_amenities (is_active, sort_order, name);
alter table public.guest_amenities enable row level security;
revoke all on table public.guest_amenities from anon, authenticated;
grant select on table public.guest_amenities to anon, authenticated;
grant insert, update, delete on table public.guest_amenities to authenticated;
drop policy if exists "Guests may view active guest amenities" on public.guest_amenities;
drop policy if exists "Organisers may view inactive guest amenities" on public.guest_amenities;
create policy "Guests may view active guest amenities"
  on public.guest_amenities for select to anon
  using (is_active = true);
create policy "Organisers may view inactive guest amenities"
  on public.guest_amenities for select to authenticated
  using (is_active = true or public.is_wedding_admin());
drop policy if exists "Wedding admin may manage guest amenities" on public.guest_amenities;
create policy "Wedding admin may manage guest amenities"
  on public.guest_amenities for all to authenticated
  using (public.is_wedding_admin())
  with check (public.is_wedding_admin());

insert into public.guest_amenities (name, location, timing, note, is_active, show_in_updates, sort_order)
values
  ('Tea Stall', 'By the main hotel entrance', '7:00 am–10:00 am', null, true, false, 10),
  ('Breakfast', 'The Deck', '8:00 am–10:30 am', null, true, false, 20),
  ('Lunch', 'The Deck', '1:00 pm–3:00 pm', null, true, false, 30),
  ('Pool Access', 'Resort pool', '7:00 am–7:00 pm', 'Please follow the resort pool safety guidance.', true, false, 40),
  ('Laundry', 'Outside Bellevue Villa', '12 noon–6:00 pm', null, true, false, 50),
  ('Makeup Room', 'Outside Bellevue Villa', '10:00 am–6:00 pm', null, true, false, 60),
  ('Midnight Snacking Bar', 'Location to be confirmed', 'After Sangeet · 12:00 am–2:00 am', 'Hot Maggi and tea will be served.', true, false, 70)
on conflict (name) do nothing;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'guest_accommodations') then
      execute 'alter publication supabase_realtime add table public.guest_accommodations';
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'guest_amenities') then
      execute 'alter publication supabase_realtime add table public.guest_amenities';
    end if;
  end if;
end
$$;
