-- Portal identities use Supabase Auth passwords. No passwords are stored in this migration.
create or replace function public.is_wedding_admin()
returns boolean language sql stable security definer set search_path = pg_catalog, public
as $$
  select coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'false'
    and lower(coalesce(auth.jwt() ->> 'email', '')) in
      ('mgyanchandani@gmail.com', 'niranjan_g@wedding.invalid')
$$;
revoke all on function public.is_wedding_admin() from public, anon;
grant execute on function public.is_wedding_admin() to authenticated;

-- Additional RSVP guests not yet in the master list can also be allocated a room.
create table if not exists public.hotel_party_accommodations (
  member_id uuid primary key references public.rsvp_party_members(id) on delete cascade,
  property_type text not null check (property_type in ('main_hotel', 'villa')),
  property_name text not null check (char_length(btrim(property_name)) between 2 and 120),
  room_number text,
  updated_at timestamptz not null default now(),
  check ((property_type = 'main_hotel' and room_number is not null and char_length(btrim(room_number)) between 1 and 20)
      or (property_type = 'villa' and room_number is null))
);
create table if not exists public.hotel_room_changes (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null,
  previous_allocation jsonb,
  new_allocation jsonb not null,
  changed_by uuid not null,
  changed_at timestamptz not null default now()
);
alter table public.hotel_party_accommodations enable row level security;
alter table public.hotel_room_changes enable row level security;
revoke all on public.hotel_party_accommodations, public.hotel_room_changes from anon, authenticated;

create or replace function public.hotel_checkin_roster(p_query text default '')
returns table (person_id uuid, guest_name text, whatsapp text, property_type text,
  property_name text, room_number text, checked_in_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public
as $$
  with people as (
    select g.id, btrim(g.display_name) as name,
      coalesce(case when g.rsvp_source_parent_id is null then g.rsvp_whatsapp_number end, g.master_whatsapp_number) as phone,
      a.property_type, a.property_name, a.room_number
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    where g.rsvp_attending is true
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
revoke all on function public.hotel_checkin_roster(text) from public, anon;
grant execute on function public.hotel_checkin_roster(text) to authenticated;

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
  if p_type not in ('main_hotel', 'villa') or p_type is null or property is null
    or char_length(property) not between 2 and 120
    or (p_type = 'main_hotel' and (room is null or char_length(room) > 20))
    or (p_type = 'villa' and room is not null) then raise exception 'Invalid allocation'; end if;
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
revoke all on function public.hotel_set_room(uuid, text, text, text) from public, anon;
grant execute on function public.hotel_set_room(uuid, text, text, text) to authenticated;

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
  if p_whole_room and (not p_checked_in or target.property_type is distinct from 'main_hotel' or target.room_number is null)
    then raise exception 'No shared hotel room'; end if;
  for person in select * from public.hotel_checkin_roster('') r where
    (not p_whole_room and r.person_id = p_person_id) or
    (p_whole_room and r.property_type = 'main_hotel' and r.property_name = target.property_name and r.room_number = target.room_number)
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
revoke all on function public.hotel_set_checkin(uuid, boolean, boolean) from public, anon;
grant execute on function public.hotel_set_checkin(uuid, boolean, boolean) to authenticated;

-- Existing hotel access remains available to authorised staff accounts.
insert into public.hotel_staff(email) values ('grapecountystaff@wedding.invalid') on conflict (email) do nothing;

-- Include active unlisted RSVP guests in the downloadable master workbook.
create or replace function public.admin_export_rsvp_additions()
returns table (member_id uuid, full_name text, property_type text, property_name text, room_number text)
language sql stable security definer set search_path = pg_catalog, public
as $$
  select m.id, m.full_name, a.property_type, a.property_name, a.room_number
  from public.rsvp_party_members m
  join public.guest_list parent on parent.id = m.parent_guest_id and parent.rsvp_attending is true
  left join public.hotel_party_accommodations a on a.member_id = m.id
  where public.is_wedding_admin() and m.active and m.matched_guest_id is null
    and not exists (select 1 from public.guest_list g where lower(btrim(g.display_name)) = lower(btrim(m.full_name)))
$$;
revoke all on function public.admin_export_rsvp_additions() from public, anon;
grant execute on function public.admin_export_rsvp_additions() to authenticated;

create or replace function public.import_wedding_guest_roster_v2(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  master_rows jsonb;
  item jsonb;
  member uuid;
  member_name text;
  result jsonb := '{"inserted":0,"updated":0}'::jsonb;
  additions integer := 0;
begin
  if not public.is_wedding_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5000
    then raise exception 'Invalid roster size'; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into master_rows
    from jsonb_array_elements(p_rows) x where nullif(x->>'member_id', '') is null;
  if jsonb_array_length(master_rows) > 0 then
    result := public.import_wedding_guest_roster(master_rows);
  end if;
  if exists (select 1 from jsonb_array_elements(p_rows) x where nullif(x->>'member_id', '') is not null
    group by x->>'member_id' having count(*) > 1) then raise exception 'Duplicate RSVP addition'; end if;
  for item in select x from jsonb_array_elements(p_rows) x where nullif(x->>'member_id', '') is not null loop
    member := (item->>'member_id')::uuid;
    select m.full_name into member_name from public.rsvp_party_members m
      join public.guest_list parent on parent.id = m.parent_guest_id and parent.rsvp_attending is true
      where m.id = member and m.active and m.matched_guest_id is null;
    if member_name is null or lower(btrim(member_name)) <> lower(btrim(item->>'source_name'))
      then raise exception 'RSVP addition changed; download a fresh list'; end if;
    if nullif(item->>'property_type', '') is not null then
      perform public.hotel_set_room(member, item->>'property_type', item->>'property_name', item->>'room_number');
    end if;
    additions := additions + 1;
  end loop;
  return result || jsonb_build_object('additions', additions);
end
$$;
revoke all on function public.import_wedding_guest_roster_v2(jsonb) from public, anon;
grant execute on function public.import_wedding_guest_roster_v2(jsonb) to authenticated;

-- The document view and bulk download follow the same attending-only roster.
create or replace function public.hotel_search_guest_documents(p_query text)
returns table (guest_id uuid, guest_name text, room_number text, property_name text, documents jsonb)
language sql stable security definer set search_path = pg_catalog, public
as $$
  select r.person_id, r.guest_name, r.room_number, r.property_name,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'object_path', p.object_path,
      'display_filename', regexp_replace(r.guest_name, '[^[:alnum:] -]', '', 'g')
        || case when r.room_number is null then '' else '-' || regexp_replace(r.room_number, '[^[:alnum:]-]', '', 'g') end
        || '.' || split_part(p.object_path, '.', 2)
    ) order by p.created_at desc)
    from public.guest_id_proofs p left join public.rsvp_party_members m on m.id = p.party_member_id
    where coalesce(m.matched_guest_id, p.party_member_id, p.guest_id) = r.person_id), '[]'::jsonb)
  from public.hotel_checkin_roster(coalesce(p_query, '')) r
  where public.can_review_guest_ids() and (
    btrim(coalesce(p_query, '')) <> '' or exists (
      select 1 from public.guest_id_proofs p left join public.rsvp_party_members m on m.id = p.party_member_id
      where coalesce(m.matched_guest_id, p.party_member_id, p.guest_id) = r.person_id
    )
  )
  order by r.guest_name limit 50
$$;
revoke all on function public.hotel_search_guest_documents(text) from public, anon;
grant execute on function public.hotel_search_guest_documents(text) to authenticated;

create or replace function public.hotel_id_review_list()
returns table (id uuid, guest_name text, room_number text, object_path text, display_filename text, created_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public
as $$
  select p.id, r.guest_name, r.room_number, p.object_path,
    regexp_replace(r.guest_name, '[^[:alnum:] -]', '', 'g')
      || case when r.room_number is null then '' else '-' || regexp_replace(r.room_number, '[^[:alnum:]-]', '', 'g') end
      || '.' || split_part(p.object_path, '.', 2), p.created_at
  from public.guest_id_proofs p left join public.rsvp_party_members m on m.id = p.party_member_id
  join public.hotel_checkin_roster('') r on r.person_id = coalesce(m.matched_guest_id, p.party_member_id, p.guest_id)
  where public.can_review_guest_ids()
$$;
revoke all on function public.hotel_id_review_list() from public, anon;
grant execute on function public.hotel_id_review_list() to authenticated;
