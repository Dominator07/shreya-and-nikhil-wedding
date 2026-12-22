begin;

create table if not exists public.id_upload_cleanup (
  uploader_id uuid not null,
  object_path text primary key,
  created_at timestamptz not null default now()
);
alter table public.id_upload_cleanup enable row level security;
revoke all on public.id_upload_cleanup from anon, authenticated;

create or replace function public.my_pending_id_cleanup()
returns setof text language sql stable security definer set search_path = pg_catalog, public as $$
  select object_path from public.id_upload_cleanup
  where uploader_id = auth.uid() and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
$$;
create or replace function public.confirm_my_id_cleanup(p_paths text[])
returns void language sql security definer set search_path = pg_catalog, public as $$
  delete from public.id_upload_cleanup c where c.uploader_id = auth.uid()
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    and c.object_path = any(p_paths)
    and not exists (select 1 from storage.objects o where o.bucket_id = 'guest-id-proofs' and o.name = c.object_path)
$$;
revoke all on function public.my_pending_id_cleanup(), public.confirm_my_id_cleanup(text[]) from public, anon;
grant execute on function public.my_pending_id_cleanup(), public.confirm_my_id_cleanup(text[]) to authenticated;

-- Only the same anonymous uploader can replace their previous submissions.
-- A name alone must never authorize deletion of someone else's identity document.
create or replace function public.replace_my_prearrival_document(p_first_name text, p_last_name text, p_path text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare new_id uuid; old_paths text[]; name_key text;
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    then raise exception 'Access denied'; end if;
  name_key := lower(btrim(coalesce(p_first_name, '') || ' ' || coalesce(p_last_name, '')));
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':' || name_key, 0));
  new_id := public.register_prearrival_document(p_first_name, p_last_name, p_path);
  with removed as (
    delete from public.guest_id_proofs p
    where p.id <> new_id and p.uploader_id = auth.uid() and p.guest_id is null
      and p.party_member_id is null
      and lower(btrim(coalesce(p.submitted_first_name, '') || ' ' || coalesce(p.submitted_last_name, ''))) = name_key
    returning p.object_path
  ) select coalesce(array_agg(object_path), array[]::text[]) into old_paths from removed;
  insert into public.id_upload_cleanup(uploader_id, object_path)
    select auth.uid(), unnest(old_paths) on conflict (object_path) do nothing;
  return jsonb_build_object('id', new_id, 'previous_paths', old_paths);
end
$$;
revoke all on function public.replace_my_prearrival_document(text,text,text) from public, anon;
grant execute on function public.replace_my_prearrival_document(text,text,text) to authenticated;

create or replace function public.replace_my_helper_document(p_token text, p_guest_id uuid, p_path text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare new_id uuid; old_paths text[];
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
    or not public.valid_wedding_helper_token(p_token) then raise exception 'Access denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':' || p_guest_id::text, 0));
  new_id := public.helper_register_guest_document(p_token, p_guest_id, p_path);
  with removed as (
    delete from public.guest_id_proofs p
    where p.id <> new_id and p.uploader_id = auth.uid() and p.guest_id = p_guest_id
      and p.party_member_id is null
    returning p.object_path
  ) select coalesce(array_agg(object_path), array[]::text[]) into old_paths from removed;
  insert into public.id_upload_cleanup(uploader_id, object_path)
    select auth.uid(), unnest(old_paths) on conflict (object_path) do nothing;
  return jsonb_build_object('id', new_id, 'previous_paths', old_paths);
end
$$;
revoke all on function public.replace_my_helper_document(text,uuid,text) from public, anon;
grant execute on function public.replace_my_helper_document(text,uuid,text) to authenticated;
commit;
