begin;
-- A revocable bearer link grants only roster lookup and ID submission.
create table if not exists public.wedding_helper_access (
  singleton boolean primary key default true check (singleton),
  token_hash text not null
);
alter table public.wedding_helper_access enable row level security;
revoke all on public.wedding_helper_access from anon, authenticated;

create or replace function public.set_wedding_helper_token(p_token text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_wedding_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
  if p_token is null then
    delete from public.wedding_helper_access;
  else
    if p_token !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token'; end if;
    insert into public.wedding_helper_access(singleton, token_hash)
      values (true, encode(sha256(convert_to(p_token, 'UTF8')), 'hex'))
      on conflict (singleton) do update set token_hash = excluded.token_hash;
  end if;
end
$$;
revoke all on function public.set_wedding_helper_token(text) from public, anon;
grant execute on function public.set_wedding_helper_token(text) to authenticated;

create or replace function public.valid_wedding_helper_token(p_token text)
returns boolean language sql stable security definer set search_path = pg_catalog, public as $$
  select coalesce(p_token ~ '^[0-9a-f]{64}$', false) and exists (
    select 1 from public.wedding_helper_access
    where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  )
$$;
revoke all on function public.valid_wedding_helper_token(text) from public, anon, authenticated;

create or replace function public.helper_guest_roster(p_token text)
returns table (guest_id uuid, guest_name text, property_type text, property_name text,
  room_number text, id_uploaded boolean)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if not public.valid_wedding_helper_token(p_token) then raise exception 'Access denied'; end if;
  return query select g.id, g.display_name, a.property_type, a.property_name, a.room_number,
    exists (select 1 from public.guest_id_proofs p where p.guest_id = g.id)
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    order by g.display_name, g.id;
end
$$;
revoke all on function public.helper_guest_roster(text) from public;
grant execute on function public.helper_guest_roster(text) to anon, authenticated;

create or replace function public.helper_register_guest_document(p_token text, p_guest_id uuid, p_path text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare n text; room text; result uuid;
begin
  if not public.valid_wedding_helper_token(p_token) or auth.uid() is null
    or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    or split_part(p_path, '/', 1) <> auth.uid()::text
    or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    or not exists (select 1 from storage.objects where bucket_id = 'guest-id-proofs' and name = p_path)
  then raise exception 'Invalid upload or access'; end if;
  select g.display_name, a.room_number into n, room from public.guest_list g
    left join public.guest_accommodations a on a.guest_id = g.id where g.id = p_guest_id;
  if n is null then raise exception 'Guest not found'; end if;
  insert into public.guest_id_proofs(guest_id, uploader_id, object_path, display_filename, room_number)
    values (p_guest_id, auth.uid(), p_path,
      regexp_replace(n, '[^[:alnum:] -]', '', 'g') ||
      case when room is null then '' else '-' || regexp_replace(room, '[^[:alnum:]-]', '', 'g') end ||
      '.' || split_part(p_path, '.', 2), room) returning id into result;
  return result;
end
$$;
revoke all on function public.helper_register_guest_document(text,uuid,text) from public, anon;
grant execute on function public.helper_register_guest_document(text,uuid,text) to authenticated;

-- Return only status to the hotel table, with no document paths.
create or replace function public.hotel_roster_with_id_status()
returns table (person_id uuid, guest_name text, whatsapp text, property_type text,
  property_name text, room_number text, checked_in_at timestamptz, id_uploaded boolean, guest_side text)
language sql stable security definer set search_path = pg_catalog, public as $$
  select r.person_id, r.guest_name, r.whatsapp, r.property_type, r.property_name,
    r.room_number, r.checked_in_at,
    exists (select 1 from public.guest_id_proofs p left join public.rsvp_party_members m on m.id = p.party_member_id
      where coalesce(m.matched_guest_id, p.guest_id, p.party_member_id) = r.person_id),
    g.guest_side
  from public.hotel_checkin_roster('') r left join public.guest_list g on g.id = r.person_id
  where public.can_review_guest_ids()
$$;
revoke all on function public.hotel_roster_with_id_status() from public, anon;
grant execute on function public.hotel_roster_with_id_status() to authenticated;
commit;
