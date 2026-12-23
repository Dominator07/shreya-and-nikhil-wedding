-- Link pre-arrival IDs to a unique exact master-list name. Never guess between duplicates.
begin;

create or replace function public.unique_master_guest_for_id(p_name text)
returns uuid language sql stable security definer set search_path = pg_catalog, public as $$
  select (array_agg(g.id))[1] from public.guest_list g
  where lower(regexp_replace(btrim(g.display_name), '[[:space:]]+', ' ', 'g')) =
    lower(regexp_replace(btrim(coalesce(p_name, '')), '[[:space:]]+', ' ', 'g'))
  having count(*) = 1
$$;
revoke all on function public.unique_master_guest_for_id(text) from public, anon, authenticated;

create or replace function public.replace_my_prearrival_document(p_first_name text, p_last_name text, p_path text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare new_id uuid; old_paths text[]; name_key text; matched_id uuid; room text;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    then raise exception 'Access denied'; end if;
  name_key := lower(btrim(coalesce(p_first_name, '') || ' ' || coalesce(p_last_name, '')));
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':' || name_key, 0));
  new_id := public.register_prearrival_document(p_first_name, p_last_name, p_path);
  matched_id := public.unique_master_guest_for_id(name_key);
  if matched_id is not null then
    select a.room_number into room from public.guest_accommodations a where a.guest_id = matched_id;
    update public.guest_id_proofs set guest_id = matched_id, room_number = room,
      display_filename = regexp_replace(btrim(p_first_name || ' ' || coalesce(p_last_name, '')), '[^[:alnum:] -]', '', 'g')
        || case when room is null then '' else '-' || regexp_replace(room, '[^[:alnum:]-]', '', 'g') end
        || '.' || split_part(p_path, '.', 2)
      where id = new_id;
  end if;
  -- Replace only this uploader's prior copy, never another uploader's identity file.
  with removed as (
    delete from public.guest_id_proofs p
    where p.id <> new_id and p.uploader_id = auth.uid() and p.party_member_id is null
      and ((matched_id is not null and p.guest_id = matched_id) or
        (p.guest_id is null and lower(btrim(coalesce(p.submitted_first_name, '') || ' ' || coalesce(p.submitted_last_name, ''))) = name_key))
    returning p.object_path
  ) select coalesce(array_agg(object_path), array[]::text[]) into old_paths from removed;
  insert into public.id_upload_cleanup(uploader_id, object_path)
    select auth.uid(), unnest(old_paths) on conflict (object_path) do nothing;
  return jsonb_build_object('id', new_id);
end
$$;
revoke all on function public.replace_my_prearrival_document(text,text,text) from public, anon;
grant execute on function public.replace_my_prearrival_document(text,text,text) to authenticated;

-- Repair earlier unlinked submissions only where the stored name has exactly one match.
with matches as (
  select p.id, public.unique_master_guest_for_id(btrim(coalesce(p.submitted_first_name, '') || ' ' || coalesce(p.submitted_last_name, ''))) as guest_id
  from public.guest_id_proofs p where p.guest_id is null and p.party_member_id is null
)
update public.guest_id_proofs p set guest_id = m.guest_id,
  room_number = (select a.room_number from public.guest_accommodations a where a.guest_id = m.guest_id)
from matches m where p.id = m.id and m.guest_id is not null;
commit;
