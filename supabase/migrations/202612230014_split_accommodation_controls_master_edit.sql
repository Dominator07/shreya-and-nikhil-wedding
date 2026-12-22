-- Split guest-facing accommodation visibility and enable individual master edits.
begin;
insert into public.wedding_settings(key, bool_value)
values ('guest_accommodation_search_visible', false) on conflict (key) do nothing;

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
      where key = 'guest_accommodation_search_visible' and bool_value = true
    )
  order by guest.display_name
  limit 12
$$;
revoke all on function public.search_guest_accommodations(text) from public;
grant execute on function public.search_guest_accommodations(text) to anon, authenticated;

create or replace function public.admin_update_master_guest(
  p_id uuid, p_first text, p_last text, p_phone text, p_type text, p_property text, p_room text
) returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  f text := btrim(coalesce(p_first, ''));
  l text := btrim(coalesce(p_last, ''));
  phone text := nullif(btrim(p_phone), '');
  typ text := nullif(btrim(p_type), '');
  prop text := nullif(btrim(p_property), '');
  room text := nullif(btrim(p_room), '');
begin
  if not public.is_wedding_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
  if char_length(f) not between 1 and 80 or char_length(l) > 80
    or f ~ '[[:space:]]' or l ~ '[[:space:]]'
    or (phone is not null and (char_length(phone) not between 8 and 24 or phone !~ '^[+0-9() -]+$'
      or regexp_replace(phone, '[^0-9]', '', 'g') !~ '^[0-9]{7,18}$'))
    or (typ is not null and typ not in ('main_hotel','villa','sky_room','condo_room'))
    or (typ is null and (prop is not null or room is not null))
    or (typ is not null and (prop is null or char_length(prop) not between 2 and 120
      or room is null or char_length(room) > case when typ = 'villa' then 120 else 20 end))
    then raise exception 'Invalid guest details'; end if;
  update public.guest_list set first_name = f, last_name = l, master_whatsapp_number = phone where id = p_id;
  if not found then raise exception 'Guest not found'; end if;
  if typ is null then
    delete from public.guest_accommodations where guest_id = p_id;
  else
    insert into public.guest_accommodations(guest_id, property_type, property_name, room_number, updated_at)
      values (p_id, typ, prop, room, now())
      on conflict (guest_id) do update set property_type = excluded.property_type,
        property_name = excluded.property_name, room_number = excluded.room_number, updated_at = now();
  end if;
end
$$;
revoke all on function public.admin_update_master_guest(uuid,text,text,text,text,text,text) from public, anon;
grant execute on function public.admin_update_master_guest(uuid,text,text,text,text,text,text) to authenticated;
commit;
