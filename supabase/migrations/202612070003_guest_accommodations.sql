-- Keep each test guest's resort assignment linked to the master guest list.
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
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select guest.id, guest.display_name, stay.property_type, stay.property_name, stay.room_number
  from public.guest_list as guest
  join public.guest_accommodations as stay on stay.guest_id = guest.id
  where lower(btrim(guest.first_name)) = lower(btrim(coalesce(p_first_name, '')))
    and lower(btrim(guest.last_name)) = lower(btrim(coalesce(p_last_name, '')))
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
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select guest.id, guest.display_name, stay.property_type, stay.property_name, stay.room_number
  from public.guest_list as guest
  join public.guest_accommodations as stay on stay.guest_id = guest.id
  where char_length(btrim(coalesce(p_query, ''))) between 2 and 80
    and position(lower(btrim(p_query)) in lower(guest.display_name)) > 0
  order by guest.display_name
  limit 12
$$;
revoke all on function public.search_guest_accommodations(text) from public;
grant execute on function public.search_guest_accommodations(text) to anon, authenticated;
