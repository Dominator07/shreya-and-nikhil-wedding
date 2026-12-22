-- Staff document index and explicit linking of unverified uploads.
begin;
-- Staff explicitly match a public submission to a master guest after reviewing it.
create or replace function public.hotel_link_unverified_document(p_document_id uuid, p_guest_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare n text; room text;
begin
  if not public.can_review_guest_ids() or auth.uid() is null then raise exception 'Access denied'; end if;
  select g.display_name, a.room_number into n, room from public.guest_list g
    left join public.guest_accommodations a on a.guest_id = g.id where g.id = p_guest_id;
  if n is null then raise exception 'Guest not found'; end if;
  update public.guest_id_proofs set guest_id = p_guest_id, room_number = room
    where id = p_document_id and guest_id is null and party_member_id is null;
  if not found then raise exception 'Unlinked document not found'; end if;
end
$$;
revoke all on function public.hotel_link_unverified_document(uuid,uuid) from public, anon;
grant execute on function public.hotel_link_unverified_document(uuid,uuid) to authenticated;
create or replace function public.hotel_document_index()
returns table (id uuid, guest_id uuid, guest_name text, room_number text, object_path text,
  display_filename text, created_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public as $$
  select p.id, r.person_id, coalesce(r.guest_name, btrim(coalesce(p.submitted_first_name, '') || ' ' || coalesce(p.submitted_last_name, ''))),
    r.room_number, p.object_path, p.display_filename, p.created_at
  from public.guest_id_proofs p left join public.rsvp_party_members m on m.id = p.party_member_id
  left join public.hotel_checkin_roster('') r on r.person_id = coalesce(m.matched_guest_id, p.party_member_id, p.guest_id)
  where public.can_review_guest_ids()
$$;
revoke all on function public.hotel_document_index() from public, anon;
grant execute on function public.hotel_document_index() to authenticated;
commit;
