-- Pre-arrival submissions are unverified and never create or modify master guests.
begin;
alter table public.guest_id_proofs
  alter column guest_id drop not null,
  add column if not exists submitted_first_name text,
  add column if not exists submitted_last_name text;
alter table public.guest_id_proofs
  add constraint guest_id_proofs_recipient_check check (
    guest_id is not null or (
      submitted_first_name is not null and char_length(btrim(submitted_first_name)) between 1 and 80
      and char_length(coalesce(submitted_last_name, '')) <= 80
      and party_member_id is null
    )
  );

create or replace function public.register_prearrival_document(p_first_name text, p_last_name text, p_path text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  first_name text := btrim(coalesce(p_first_name, ''));
  last_name text := btrim(coalesce(p_last_name, ''));
  full_name text;
  filename text;
  proof_id uuid;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    or char_length(first_name) not between 1 and 80 or char_length(last_name) > 80
    or split_part(p_path, '/', 1) <> auth.uid()::text
    or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    or not exists (select 1 from storage.objects where bucket_id = 'guest-id-proofs' and name = p_path)
  then raise exception 'Invalid upload'; end if;
  full_name := btrim(first_name || ' ' || last_name);
  filename := coalesce(nullif(btrim(regexp_replace(full_name, '[^[:alnum:] -]', '', 'g')), ''), 'Guest')
    || '.' || split_part(p_path, '.', 2);
  insert into public.guest_id_proofs(guest_id, uploader_id, object_path, display_filename, submitted_first_name, submitted_last_name)
    values (null, auth.uid(), p_path, filename, first_name, last_name) returning id into proof_id;
  return proof_id;
end
$$;
revoke all on function public.register_prearrival_document(text, text, text) from public, anon;
grant execute on function public.register_prearrival_document(text, text, text) to authenticated;

-- Keep verified records and unverified submissions visible to authorised reviewers.
create or replace function public.hotel_search_guest_documents(p_query text)
returns table (guest_id uuid, guest_name text, room_number text, property_name text, documents jsonb)
language sql stable security definer set search_path = pg_catalog, public
as $$
  with existing as (
    select r.person_id as guest_id, r.guest_name, r.room_number, r.property_name,
      coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'object_path', p.object_path,
        'display_filename', regexp_replace(r.guest_name, '[^[:alnum:] -]', '', 'g')
          || case when r.room_number is null then '' else '-' || regexp_replace(r.room_number, '[^[:alnum:]-]', '', 'g') end
          || '.' || split_part(p.object_path, '.', 2)
      ) order by p.created_at desc)
      from public.guest_id_proofs p left join public.rsvp_party_members m on m.id = p.party_member_id
      where p.guest_id is not null and coalesce(m.matched_guest_id, p.party_member_id, p.guest_id) = r.person_id), '[]'::jsonb) as documents
    from public.hotel_checkin_roster(coalesce(p_query, '')) r
  ), unverified as (
    select p.id as guest_id, btrim(p.submitted_first_name || ' ' || coalesce(p.submitted_last_name, '')) as guest_name,
      null::text as room_number, 'Unverified submission'::text as property_name,
      jsonb_build_array(jsonb_build_object('id', p.id, 'object_path', p.object_path, 'display_filename', p.display_filename)) as documents
    from public.guest_id_proofs p where p.guest_id is null
  ), combined as (select * from existing union all select * from unverified)
  select c.* from combined c where public.can_review_guest_ids() and (
    (btrim(coalesce(p_query, '')) = '' and jsonb_array_length(c.documents) > 0)
    or (btrim(coalesce(p_query, '')) <> '' and (
      position(lower(btrim(p_query)) in lower(c.guest_name)) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(c.room_number, ''))) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(c.property_name, ''))) > 0
    ))
  ) order by c.guest_name limit 50
$$;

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
  where public.can_review_guest_ids() and p.guest_id is not null
  union all
  select p.id, btrim(p.submitted_first_name || ' ' || coalesce(p.submitted_last_name, '')), null::text,
    p.object_path, p.display_filename, p.created_at
  from public.guest_id_proofs p where p.guest_id is null and public.can_review_guest_ids()
$$;
-- Existing review functions retain their privileges on replacement.
commit;
