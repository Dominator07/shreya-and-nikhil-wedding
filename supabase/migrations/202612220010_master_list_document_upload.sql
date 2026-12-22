-- Document uploads and hotel check-in use the master list without an RSVP.
-- Existing RSVP records, documents and check-ins are retained.
-- CREATE OR REPLACE preserves the existing function privileges.
begin;
create or replace function public.hotel_checkin_roster(p_query text default '')
returns table (person_id uuid, guest_name text, whatsapp text, property_type text,
  property_name text, room_number text, checked_in_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public
as $$
  with people as (
    select g.id, btrim(g.display_name) as name,
      coalesce(g.master_whatsapp_number, case when g.rsvp_source_parent_id is null then g.rsvp_whatsapp_number end) as phone,
      a.property_type, a.property_name, a.room_number
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    union all
    select m.id, m.full_name, null::text, a.property_type, a.property_name, a.room_number
    from public.rsvp_party_members m
    join public.guest_list parent on parent.id = m.parent_guest_id and parent.rsvp_attending is true
    left join public.hotel_party_accommodations a on a.member_id = m.id
    where m.active and m.matched_guest_id is null and not exists (
      select 1 from public.guest_list g where lower(btrim(g.display_name)) = lower(btrim(m.full_name))
    )
  )
  select p.id, p.name, p.phone, p.property_type, p.property_name, p.room_number, c.checked_in_at
  from people p left join public.hotel_checkins c on c.person_id = p.id
  where public.can_review_guest_ids() and (
    btrim(coalesce(p_query, '')) = '' or position(lower(btrim(p_query)) in lower(p.name)) > 0
    or position(lower(btrim(p_query)) in lower(coalesce(p.room_number, ''))) > 0
    or position(lower(btrim(p_query)) in lower(coalesce(p.property_name, ''))) > 0
  )
$$;

create or replace function public.hotel_set_room(p_person_id uuid, p_type text, p_property text, p_room text)
returns void language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  previous jsonb;
  allocation jsonb;
  room text := nullif(btrim(p_room), '');
  property text := nullif(btrim(p_property), '');
begin
  if not public.can_review_guest_ids() or auth.uid() is null then raise exception 'Access denied'; end if;
  if p_type not in ('main_hotel', 'villa', 'sky_room', 'condo_room') or p_type is null or property is null
    or char_length(property) not between 2 and 120
    or (room is null or char_length(room) > case when p_type = 'villa' then 120 else 20 end) then raise exception 'Invalid allocation'; end if;
  select jsonb_build_object('property_type', r.property_type, 'property_name', r.property_name, 'room_number', r.room_number)
    into previous from public.hotel_checkin_roster('') r where r.person_id = p_person_id;
  if previous is null then raise exception 'Guest not found'; end if;
  if exists (select 1 from public.guest_list where id = p_person_id) then
    insert into public.guest_accommodations(guest_id, property_type, property_name, room_number, updated_at)
      values (p_person_id, p_type, property, room, now())
      on conflict (guest_id) do update set property_type = excluded.property_type,
        property_name = excluded.property_name, room_number = excluded.room_number, updated_at = now();
  else
    insert into public.hotel_party_accommodations(member_id, property_type, property_name, room_number, updated_at)
      values (p_person_id, p_type, property, room, now())
      on conflict (member_id) do update set property_type = excluded.property_type,
        property_name = excluded.property_name, room_number = excluded.room_number, updated_at = now();
  end if;
  allocation := jsonb_build_object('property_type', p_type, 'property_name', property, 'room_number', room);
  insert into public.hotel_room_changes(person_id, previous_allocation, new_allocation, changed_by)
    values (p_person_id, previous, allocation, auth.uid());
end
$$;


create or replace function public.register_guest_id_proof(p_guest_id uuid, p_path text)
returns text language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  guest_name text;
  room text;
  extension text;
  filename text;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    or split_part(p_path, '/', 1) <> auth.uid()::text
    or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    or not exists (select 1 from storage.objects where bucket_id = 'guest-id-proofs' and name = p_path)
  then raise exception 'Invalid upload'; end if;
  select g.display_name, a.room_number into guest_name, room
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    where g.id = p_guest_id;
  if guest_name is null then raise exception 'Guest not found'; end if;
  extension := split_part(p_path, '.', 2);
  filename := regexp_replace(guest_name, '[^[:alnum:] -]', '', 'g')
    || case when room is null then '' else '-' || regexp_replace(room, '[^[:alnum:]-]', '', 'g') end
    || '.' || extension;
  insert into public.guest_id_proofs (guest_id, uploader_id, object_path, display_filename, room_number)
    values (p_guest_id, auth.uid(), p_path, filename, room)
    on conflict (object_path) do nothing;
  return filename;
end
$$;

commit;
