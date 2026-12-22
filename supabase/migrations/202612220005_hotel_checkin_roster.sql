-- Manual hotel check-in status and an audit trail for each status change.
create table if not exists public.hotel_checkins (
  person_id uuid primary key,
  guest_id uuid unique references public.guest_list(id) on delete cascade,
  member_id uuid unique references public.rsvp_party_members(id) on delete cascade,
  checked_in_at timestamptz,
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  check ((guest_id is not null and member_id is null and person_id = guest_id)
      or (member_id is not null and guest_id is null and person_id = member_id))
);
create table if not exists public.hotel_checkin_events (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null,
  checked_in boolean not null,
  staff_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.hotel_checkins enable row level security;
alter table public.hotel_checkin_events enable row level security;
revoke all on public.hotel_checkins, public.hotel_checkin_events from anon, authenticated;

create or replace function public.hotel_checkin_roster(p_query text default '')
returns table (person_id uuid, guest_name text, whatsapp text, property_type text,
  property_name text, room_number text, checked_in_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public
as $$
  with people as (
    select g.id, g.display_name as name,
      coalesce(case when g.rsvp_source_parent_id is null then g.rsvp_whatsapp_number end, g.master_whatsapp_number) as phone,
      a.property_type, a.property_name, a.room_number
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    union all
    select m.id, m.full_name, null::text, null::text, null::text, null::text
    from public.rsvp_party_members m where m.active and m.matched_guest_id is null
  )
  select p.id, p.name, p.phone, p.property_type, p.property_name, p.room_number, c.checked_in_at
  from people p left join public.hotel_checkins c on c.person_id = p.id
  where public.can_review_guest_ids() and (
    btrim(coalesce(p_query, '')) = '' or
    position(lower(btrim(p_query)) in lower(p.name)) > 0 or
    position(lower(btrim(p_query)) in lower(coalesce(p.room_number, ''))) > 0
  )
  order by c.checked_in_at nulls first, p.name, p.id
$$;
revoke all on function public.hotel_checkin_roster(text) from public, anon;
grant execute on function public.hotel_checkin_roster(text) to authenticated;

create or replace function public.hotel_set_checkin(p_person_id uuid, p_checked_in boolean, p_whole_room boolean default false)
returns integer language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  target_room text;
  target_property text;
  target_type text;
  person record;
  changed integer := 0;
begin
  if not public.can_review_guest_ids() or auth.uid() is null or p_checked_in is null
  then raise exception 'Access denied'; end if;
  if p_whole_room then
    if not p_checked_in then raise exception 'Room action only supports check-in'; end if;
    select a.room_number, a.property_name, a.property_type into target_room, target_property, target_type
      from public.guest_accommodations a where a.guest_id = p_person_id;
    if target_room is null or target_type <> 'main_hotel' then raise exception 'No shared hotel room'; end if;
  end if;
  for person in
    select g.id, g.id as guest_id, null::uuid as member_id
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    where (not p_whole_room and g.id = p_person_id) or
      (p_whole_room and a.property_type = 'main_hotel' and a.property_name = target_property and a.room_number = target_room)
    union all
    select m.id, null::uuid, m.id from public.rsvp_party_members m
    where not p_whole_room and m.id = p_person_id and m.active and m.matched_guest_id is null
  loop
    if p_checked_in and exists (select 1 from public.hotel_checkins c where c.person_id = person.id and c.checked_in_at is not null)
      then continue; end if;
    insert into public.hotel_checkins(person_id, guest_id, member_id, checked_in_at, updated_by, updated_at)
      values (person.id, person.guest_id, person.member_id, case when p_checked_in then now() else null end, auth.uid(), now())
      on conflict (person_id) do update set checked_in_at = excluded.checked_in_at,
        updated_by = excluded.updated_by, updated_at = excluded.updated_at;
    insert into public.hotel_checkin_events(person_id, checked_in, staff_id)
      values (person.id, p_checked_in, auth.uid());
    changed := changed + 1;
  end loop;
  if changed = 0 and not p_whole_room and not exists (select 1 from public.hotel_checkins where person_id = p_person_id)
    then raise exception 'Guest not found'; end if;
  return changed;
end
$$;
revoke all on function public.hotel_set_checkin(uuid, boolean, boolean) from public, anon;
grant execute on function public.hotel_set_checkin(uuid, boolean, boolean) to authenticated;
