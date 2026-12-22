-- Extend the private ID bucket and registration to support PDF documents.
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf']
where id = 'guest-id-proofs';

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
    where g.id = p_guest_id and g.rsvp_attending = true;
  if guest_name is null then raise exception 'An attending RSVP is required'; end if;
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
revoke all on function public.register_guest_id_proof(uuid, text) from public, anon;
grant execute on function public.register_guest_id_proof(uuid, text) to authenticated;
