-- Hotel staff can manage check-in documents without exposing the private bucket.
create policy "Hotel staff upload ID documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'guest-id-proofs' and public.can_review_guest_ids()
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Hotel staff delete ID documents" on storage.objects for delete to authenticated
  using (bucket_id = 'guest-id-proofs' and public.can_review_guest_ids());

create or replace function public.hotel_search_guest_documents(p_query text)
returns table (guest_id uuid, guest_name text, room_number text, property_name text, documents jsonb)
language sql stable security definer set search_path = pg_catalog, public
as $$
  select g.id, g.display_name, a.room_number, a.property_name,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id', p.id, 'object_path', p.object_path,
      'display_filename', regexp_replace(g.display_name, '[^[:alnum:] -]', '', 'g')
        || case when a.room_number is null then '' else '-' || regexp_replace(a.room_number, '[^[:alnum:]-]', '', 'g') end
        || '.' || split_part(p.object_path, '.', 2)
    ) order by p.created_at desc)
    from public.guest_id_proofs p where p.guest_id = g.id), '[]'::jsonb)
  from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
  where public.can_review_guest_ids() and (
    (btrim(coalesce(p_query, '')) = '' and exists (select 1 from public.guest_id_proofs p where p.guest_id = g.id))
    or (btrim(coalesce(p_query, '')) <> '' and (
      position(lower(btrim(p_query)) in lower(g.display_name)) > 0
      or position(lower(btrim(p_query)) in lower(coalesce(a.room_number, ''))) > 0
    ))
  )
  order by g.display_name limit 50
$$;
revoke all on function public.hotel_search_guest_documents(text) from public, anon;
grant execute on function public.hotel_search_guest_documents(text) to authenticated;

create or replace function public.hotel_register_guest_document(p_guest_id uuid, p_path text)
returns uuid language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  guest_name text;
  room text;
  filename text;
  proof_id uuid;
begin
  if not public.can_review_guest_ids() or auth.uid() is null
    or split_part(p_path, '/', 1) <> auth.uid()::text
    or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
    or not exists (select 1 from storage.objects where bucket_id = 'guest-id-proofs' and name = p_path)
  then raise exception 'Invalid upload'; end if;
  select g.display_name, a.room_number into guest_name, room
    from public.guest_list g left join public.guest_accommodations a on a.guest_id = g.id
    where g.id = p_guest_id;
  if guest_name is null then raise exception 'Guest not found'; end if;
  filename := regexp_replace(guest_name, '[^[:alnum:] -]', '', 'g')
    || case when room is null then '' else '-' || regexp_replace(room, '[^[:alnum:]-]', '', 'g') end
    || '.' || split_part(p_path, '.', 2);
  insert into public.guest_id_proofs (guest_id, uploader_id, object_path, display_filename, room_number)
    values (p_guest_id, auth.uid(), p_path, filename, room) returning id into proof_id;
  return proof_id;
end
$$;
revoke all on function public.hotel_register_guest_document(uuid, text) from public, anon;
grant execute on function public.hotel_register_guest_document(uuid, text) to authenticated;

-- Remove metadata only after the Storage API has removed the underlying file.
create or replace function public.hotel_remove_guest_document_record(p_id uuid)
returns boolean language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  if not public.can_review_guest_ids() then raise exception 'Access denied'; end if;
  if exists (select 1 from public.guest_id_proofs p join storage.objects o
    on o.bucket_id = 'guest-id-proofs' and o.name = p.object_path where p.id = p_id)
  then raise exception 'Remove the stored file first'; end if;
  delete from public.guest_id_proofs where id = p_id;
  return found;
end
$$;
revoke all on function public.hotel_remove_guest_document_record(uuid) from public, anon;
grant execute on function public.hotel_remove_guest_document_record(uuid) to authenticated;
