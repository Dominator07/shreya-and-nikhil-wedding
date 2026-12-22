-- Preserve existing allocations without rewriting guest records.
-- Review legacy Main Hotel Premise records and assign Sky Room or Condo Room.
begin;
alter table public.guest_accommodations
  drop constraint if exists guest_accommodations_property_type_check,
  drop constraint if exists guest_accommodation_room_matches_property;
alter table public.hotel_party_accommodations
  drop constraint if exists hotel_party_accommodations_property_type_check,
  drop constraint if exists hotel_party_accommodations_check;

alter table public.guest_accommodations
  add constraint guest_accommodations_property_type_check check (property_type in ('main_hotel', 'villa', 'sky_room', 'condo_room')),
  add constraint guest_accommodation_room_matches_property check (
    (property_type = 'villa' and room_number is null)
    or (room_number is not null and char_length(btrim(room_number)) between 1 and
      case when property_type = 'villa' then 120 else 20 end));
alter table public.hotel_party_accommodations
  add constraint hotel_party_accommodations_property_type_check check (property_type in ('main_hotel', 'villa', 'sky_room', 'condo_room')),
  add constraint hotel_party_accommodations_check check (
    (property_type = 'villa' and room_number is null)
    or (room_number is not null and char_length(btrim(room_number)) between 1 and
      case when property_type = 'villa' then 120 else 20 end));

create or replace function public.import_wedding_guest_roster(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  item jsonb;
  v_first text;
  v_last text;
  v_phone text;
  v_type text;
  v_property text;
  v_room text;
  v_id uuid;
  inserted_count integer := 0;
  updated_count integer := 0;
begin
  if not public.is_wedding_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5000
    then raise exception 'Invalid roster size'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_rows) x
    group by lower(btrim(x->>'first_name')), lower(btrim(coalesce(x->>'last_name', '')))
    having count(*) > 1
  ) then raise exception 'Duplicate guest names in file'; end if;

  for item in select value from jsonb_array_elements(p_rows) loop
    v_first := btrim(coalesce(item->>'first_name', ''));
    v_last := btrim(coalesce(item->>'last_name', ''));
    v_phone := nullif(btrim(item->>'whatsapp'), '');
    v_type := nullif(btrim(item->>'property_type'), '');
    v_property := nullif(btrim(item->>'property_name'), '');
    v_room := nullif(btrim(item->>'room_number'), '');
    if char_length(v_first) not between 1 and 80 or char_length(v_last) > 80
      or (v_phone is not null and (char_length(v_phone) not between 8 and 24
        or v_phone !~ '^[+0-9() -]+$' or regexp_replace(v_phone, '[^0-9]', '', 'g') !~ '^[0-9]{7,18}$'))
      or (v_type is not null and v_type not in ('main_hotel', 'villa', 'sky_room', 'condo_room'))
      or (v_type is null and (v_property is not null or v_room is not null))
      or (v_type is not null and (v_property is null or char_length(v_property) not between 2 and 120))
      or (v_type is not null and (v_room is null or char_length(v_room) > case when v_type = 'villa' then 120 else 20 end))
      then raise exception 'Invalid guest row'; end if;

    select id into v_id from public.guest_list
      where lower(btrim(first_name)) = lower(v_first) and lower(btrim(last_name)) = lower(v_last)
      for update;
    if v_id is null then
      insert into public.guest_list(first_name, last_name, master_whatsapp_number)
        values (v_first, v_last, v_phone) returning id into v_id;
      inserted_count := inserted_count + 1;
    else
      update public.guest_list set master_whatsapp_number = coalesce(v_phone, master_whatsapp_number) where id = v_id;
      updated_count := updated_count + 1;
    end if;
    if v_type is not null then
      insert into public.guest_accommodations(guest_id, property_type, property_name, room_number, updated_at)
        values (v_id, v_type, v_property, v_room, now())
        on conflict (guest_id) do update set property_type = excluded.property_type,
          property_name = excluded.property_name, room_number = excluded.room_number, updated_at = now();
    end if;
  end loop;
  return jsonb_build_object('inserted', inserted_count, 'updated', updated_count);
end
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
  if previous is null then raise exception 'Attending guest not found'; end if;
  if exists (select 1 from public.guest_list where id = p_person_id and rsvp_attending is true) then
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

create or replace function public.hotel_set_checkin(p_person_id uuid, p_checked_in boolean, p_whole_room boolean default false)
returns integer language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  target record;
  person record;
  changed integer := 0;
  is_guest boolean;
begin
  if not public.can_review_guest_ids() or auth.uid() is null or p_checked_in is null then raise exception 'Access denied'; end if;
  select * into target from public.hotel_checkin_roster('') r where r.person_id = p_person_id;
  if not found then raise exception 'Attending guest not found'; end if;
  if p_whole_room and (not p_checked_in or target.property_type is null or target.room_number is null)
    then raise exception 'No shared hotel room'; end if;
  for person in select * from public.hotel_checkin_roster('') r where
    (not p_whole_room and r.person_id = p_person_id) or
    (p_whole_room and r.property_type = target.property_type and r.property_name = target.property_name and r.room_number = target.room_number)
  loop
    if p_checked_in and person.checked_in_at is not null then continue; end if;
    select exists(select 1 from public.guest_list where id = person.person_id) into is_guest;
    insert into public.hotel_checkins(person_id, guest_id, member_id, checked_in_at, updated_by, updated_at)
      values (person.person_id, case when is_guest then person.person_id end, case when not is_guest then person.person_id end,
        case when p_checked_in then now() end, auth.uid(), now())
      on conflict (person_id) do update set checked_in_at = excluded.checked_in_at, updated_by = excluded.updated_by, updated_at = now();
    insert into public.hotel_checkin_events(person_id, checked_in, staff_id) values (person.person_id, p_checked_in, auth.uid());
    changed := changed + 1;
  end loop;
  return changed;
end
$$;

commit;
