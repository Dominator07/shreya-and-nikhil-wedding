-- Additional people can be included without creating new invitation credentials.
create table if not exists public.rsvp_party_members (
  id uuid primary key default gen_random_uuid(),
  parent_guest_id uuid not null references public.guest_list(id) on delete cascade,
  matched_guest_id uuid references public.guest_list(id) on delete set null,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists rsvp_party_member_name_idx
  on public.rsvp_party_members(parent_guest_id, lower(btrim(full_name)));
alter table public.rsvp_party_members enable row level security;
revoke all on public.rsvp_party_members from anon, authenticated;
alter table public.guest_id_proofs add column if not exists party_member_id uuid
  references public.rsvp_party_members(id) on delete restrict;
alter table public.guest_list add column if not exists rsvp_source_parent_id uuid
  references public.guest_list(id) on delete set null;

create or replace function public.submit_family_rsvp(
  p_guest_id uuid, p_whatsapp text, p_attending boolean, p_others text[]
) returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  primary_name text;
  member_name text;
  matched_id uuid;
  member_id uuid;
  members jsonb := '[]'::jsonb;
begin
  select display_name into primary_name from public.guest_list where id = p_guest_id;
  if primary_name is null or p_attending is null or p_others is null
    or cardinality(p_others) > 4
    or exists (select 1 from unnest(p_others) n where n is null or char_length(btrim(n)) not between 2 and 120
      or lower(btrim(n)) = lower(primary_name))
    or (select count(distinct lower(btrim(n))) from unnest(p_others) n) <> cardinality(p_others)
  then raise exception 'Invalid guest list'; end if;
  if not public.submit_guest_rsvp(
    (select first_name from public.guest_list where id = p_guest_id),
    (select last_name from public.guest_list where id = p_guest_id),
    p_whatsapp, p_attending,
    case when p_attending then array[primary_name] || p_others else '{}'::text[] end
  ) then raise exception 'Invalid RSVP'; end if;
  -- A direct reply takes precedence over a reply supplied by another guest.
  update public.guest_list set rsvp_source_parent_id = null where id = p_guest_id;
  update public.rsvp_party_members set active = false where parent_guest_id = p_guest_id;
  if p_attending then
    foreach member_name in array p_others loop
      select id into matched_id from public.guest_list
        where lower(btrim(display_name)) = lower(btrim(member_name)) and id <> p_guest_id limit 1;
      insert into public.rsvp_party_members(parent_guest_id, matched_guest_id, full_name, active)
        values (p_guest_id, matched_id, btrim(member_name), true)
        on conflict (parent_guest_id, (lower(btrim(full_name)))) do update
          set matched_guest_id = excluded.matched_guest_id, active = true
        returning id into member_id;
      -- Record a reply for a rostered guest who has not already replied.
      update public.guest_list set rsvp_attending = true,
        rsvp_whatsapp_number = coalesce(rsvp_whatsapp_number, btrim(p_whatsapp)),
        rsvp_guest_names = array[display_name], rsvp_submitted_at = now(), rsvp_source_parent_id = p_guest_id
        where id = matched_id and rsvp_submitted_at is null;
      members := members || jsonb_build_array(jsonb_build_object('id', member_id, 'name', btrim(member_name)));
    end loop;
  end if;
  -- Withdraw only replies originally supplied by this guest. Preserve direct replies.
  update public.guest_list g set
    rsvp_source_parent_id = (select m.parent_guest_id from public.rsvp_party_members m
      where m.matched_guest_id = g.id and m.active and m.parent_guest_id <> p_guest_id
      order by m.created_at limit 1),
    rsvp_attending = case when exists (select 1 from public.rsvp_party_members m
      where m.matched_guest_id = g.id and m.active and m.parent_guest_id <> p_guest_id) then true else null end,
    rsvp_whatsapp_number = case when exists (select 1 from public.rsvp_party_members m
      where m.matched_guest_id = g.id and m.active and m.parent_guest_id <> p_guest_id) then g.rsvp_whatsapp_number else null end,
    rsvp_guest_names = case when exists (select 1 from public.rsvp_party_members m
      where m.matched_guest_id = g.id and m.active and m.parent_guest_id <> p_guest_id)
      then array[g.display_name] else '{}'::text[] end,
    rsvp_submitted_at = case when exists (select 1 from public.rsvp_party_members m
      where m.matched_guest_id = g.id and m.active and m.parent_guest_id <> p_guest_id)
      then g.rsvp_submitted_at else null end
  where g.rsvp_source_parent_id = p_guest_id and not exists (
    select 1 from public.rsvp_party_members m where m.parent_guest_id = p_guest_id
      and m.matched_guest_id = g.id and m.active
  );
  return members;
end
$$;
revoke all on function public.submit_family_rsvp(uuid, text, boolean, text[]) from public;
grant execute on function public.submit_family_rsvp(uuid, text, boolean, text[]) to anon, authenticated;

create or replace function public.register_party_guest_id_proof(p_parent_id uuid, p_member_id uuid, p_path text)
returns text language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  member_name text;
  room text;
  filename text;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    or split_part(p_path, '/', 1) <> auth.uid()::text
    or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    or not exists (select 1 from storage.objects where bucket_id = 'guest-id-proofs' and name = p_path)
  then raise exception 'Invalid upload'; end if;
  select m.full_name, a.room_number into member_name, room
    from public.rsvp_party_members m
    join public.guest_list parent on parent.id = m.parent_guest_id and parent.rsvp_attending = true
    left join public.guest_accommodations a on a.guest_id = m.matched_guest_id
    where m.id = p_member_id and m.parent_guest_id = p_parent_id and m.active;
  if member_name is null then raise exception 'Guest not found'; end if;
  filename := regexp_replace(member_name, '[^[:alnum:] -]', '', 'g')
    || case when room is null then '' else '-' || regexp_replace(room, '[^[:alnum:]-]', '', 'g') end
    || '.' || split_part(p_path, '.', 2);
  insert into public.guest_id_proofs(guest_id, party_member_id, uploader_id, object_path, display_filename, room_number)
    values (p_parent_id, p_member_id, auth.uid(), p_path, filename, room);
  return filename;
end
$$;
revoke all on function public.register_party_guest_id_proof(uuid, uuid, text) from public, anon;
grant execute on function public.register_party_guest_id_proof(uuid, uuid, text) to authenticated;

-- Include family documents under the actual person's name in hotel downloads.
create or replace function public.hotel_id_review_list()
returns table (id uuid, guest_name text, room_number text, object_path text, display_filename text, created_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public
as $$
  select p.id, coalesce(m.full_name, g.display_name), a.room_number, p.object_path,
    regexp_replace(coalesce(m.full_name, g.display_name), '[^[:alnum:] -]', '', 'g')
    || case when a.room_number is null then '' else '-' || regexp_replace(a.room_number, '[^[:alnum:]-]', '', 'g') end
    || '.' || split_part(p.object_path, '.', 2), p.created_at
  from public.guest_id_proofs p join public.guest_list g on g.id = p.guest_id
  left join public.rsvp_party_members m on m.id = p.party_member_id
  left join public.guest_accommodations a on a.guest_id = case when m.id is null then g.id else m.matched_guest_id end
  where public.can_review_guest_ids() order by p.created_at desc
$$;
revoke all on function public.hotel_id_review_list() from public, anon;
grant execute on function public.hotel_id_review_list() to authenticated;

-- Hotel search and manual uploads also support people added to a family RSVP.
create or replace function public.hotel_search_guest_documents(p_query text)
returns table (guest_id uuid, guest_name text, room_number text, property_name text, documents jsonb)
language sql stable security definer set search_path = pg_catalog, public
as $$
  with people as (
    select g.id, g.display_name as name, a.room_number, a.property_name, false as is_member
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    union all
    select m.id, m.full_name, a.room_number, a.property_name, true
    from public.rsvp_party_members m left join public.guest_accommodations a on a.guest_id = m.matched_guest_id
    where m.matched_guest_id is null
      and (m.active or exists (select 1 from public.guest_id_proofs p where p.party_member_id = m.id))
  )
  select g.id, g.name, g.room_number, g.property_name,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'object_path', p.object_path,
      'display_filename', regexp_replace(g.name, '[^[:alnum:] -]', '', 'g')
        || case when g.room_number is null then '' else '-' || regexp_replace(g.room_number, '[^[:alnum:]-]', '', 'g') end
        || '.' || split_part(p.object_path, '.', 2)
    ) order by p.created_at desc)
    from public.guest_id_proofs p
    where (g.is_member and p.party_member_id = g.id)
       or (not g.is_member and ((p.guest_id = g.id and p.party_member_id is null)
         or exists (select 1 from public.rsvp_party_members m where m.id = p.party_member_id and m.matched_guest_id = g.id)))), '[]'::jsonb)
  from people g
  where public.can_review_guest_ids() and (
    (btrim(coalesce(p_query, '')) = '' and exists (
      select 1 from public.guest_id_proofs p where
      (g.is_member and p.party_member_id = g.id) or
      (not g.is_member and ((p.guest_id = g.id and p.party_member_id is null)
        or exists (select 1 from public.rsvp_party_members m where m.id = p.party_member_id and m.matched_guest_id = g.id)))
    )) or (btrim(coalesce(p_query, '')) <> '' and (
      position(lower(btrim(p_query)) in lower(g.name)) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(g.room_number, ''))) > 0
    ))
  ) order by g.name limit 50
$$;
revoke all on function public.hotel_search_guest_documents(text) from public, anon;
grant execute on function public.hotel_search_guest_documents(text) to authenticated;

create or replace function public.hotel_register_guest_document(p_guest_id uuid, p_path text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  guest_name text;
  room text;
  parent_id uuid;
  member_id uuid;
  proof_id uuid;
  filename text;
begin
  if not public.can_review_guest_ids() or auth.uid() is null
    or split_part(p_path, '/', 1) <> auth.uid()::text
    or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    or not exists (select 1 from storage.objects where bucket_id = 'guest-id-proofs' and name = p_path)
  then raise exception 'Invalid upload'; end if;
  select g.id, g.display_name, a.room_number into parent_id, guest_name, room
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    where g.id = p_guest_id;
  if parent_id is null then
    select m.parent_guest_id, m.id, m.full_name, a.room_number into parent_id, member_id, guest_name, room
      from public.rsvp_party_members m left join public.guest_accommodations a on a.guest_id = m.matched_guest_id
      where m.id = p_guest_id;
  end if;
  if parent_id is null then raise exception 'Guest not found'; end if;
  filename := regexp_replace(guest_name, '[^[:alnum:] -]', '', 'g')
    || case when room is null then '' else '-' || regexp_replace(room, '[^[:alnum:]-]', '', 'g') end
    || '.' || split_part(p_path, '.', 2);
  insert into public.guest_id_proofs(guest_id, party_member_id, uploader_id, object_path, display_filename, room_number)
    values (parent_id, member_id, auth.uid(), p_path, filename, room) returning id into proof_id;
  return proof_id;
end
$$;
revoke all on function public.hotel_register_guest_document(uuid, text) from public, anon;
grant execute on function public.hotel_register_guest_document(uuid, text) to authenticated;
