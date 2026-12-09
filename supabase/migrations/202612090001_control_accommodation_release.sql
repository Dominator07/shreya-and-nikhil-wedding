-- Keep accommodation assignments private until an organiser releases them.
create table if not exists public.wedding_settings (
  key text primary key,
  bool_value boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.wedding_settings (key, bool_value)
values ('accommodation_details_visible', false)
on conflict (key) do nothing;

alter table public.wedding_settings enable row level security;
revoke all on table public.wedding_settings from anon, authenticated;
grant select on table public.wedding_settings to anon, authenticated;
grant update on table public.wedding_settings to authenticated;

drop policy if exists "Guests can read wedding settings" on public.wedding_settings;
create policy "Guests can read wedding settings"
  on public.wedding_settings for select to anon, authenticated
  using (true);

drop policy if exists "Wedding admin may update wedding settings" on public.wedding_settings;
create policy "Wedding admin may update wedding settings"
  on public.wedding_settings for update to authenticated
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
    and exists (
      select 1 from public.wedding_settings
      where key = 'accommodation_details_visible' and bool_value = true
    )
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
    and exists (
      select 1 from public.wedding_settings
      where key = 'accommodation_details_visible' and bool_value = true
    )
  order by guest.display_name
  limit 12
$$;
revoke all on function public.search_guest_accommodations(text) from public;
grant execute on function public.search_guest_accommodations(text) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'wedding_settings'
    ) then
    execute 'alter publication supabase_realtime add table public.wedding_settings';
  end if;
end
$$;
