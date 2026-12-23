-- Keep one current ID per linked person. Superseded storage objects are
-- removed through the Storage API by the uploader or automatically by hotel staff.
begin;

alter table public.guest_id_proofs add column if not exists recipient_id uuid;

-- A previously unknown name may have since been added to the master list.
update public.guest_id_proofs p set
  guest_id = public.unique_master_guest_for_id(btrim(coalesce(p.submitted_first_name, '') || ' ' || coalesce(p.submitted_last_name, '')))
where p.guest_id is null and p.party_member_id is null
  and public.unique_master_guest_for_id(btrim(coalesce(p.submitted_first_name, '') || ' ' || coalesce(p.submitted_last_name, ''))) is not null;

-- Resolve legacy family records to the same person as the master-list record.
update public.guest_id_proofs p set recipient_id =
  coalesce((select m.matched_guest_id from public.rsvp_party_members m where m.id = p.party_member_id),
    p.party_member_id, p.guest_id);

-- Keep the newest linked upload. Never guess about unlinked submissions.
with ranked as (
  select id, row_number() over (partition by recipient_id order by created_at desc, id desc) as position
  from public.guest_id_proofs where recipient_id is not null
), removed as (
  delete from public.guest_id_proofs p using ranked r
  where p.id = r.id and r.position > 1 returning p.uploader_id, p.object_path
)
insert into public.id_upload_cleanup(uploader_id, object_path)
  select uploader_id, object_path from removed on conflict (object_path) do nothing;

create unique index if not exists guest_id_proofs_one_recipient
  on public.guest_id_proofs(recipient_id) where recipient_id is not null;

create or replace function public.enforce_single_guest_id()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare target uuid;
begin
  target := coalesce(
    (select m.matched_guest_id from public.rsvp_party_members m where m.id = new.party_member_id),
    new.party_member_id, new.guest_id);
  new.recipient_id := target;
  if target is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(target::text, 0));
  if exists (select 1 from public.guest_id_proofs p
    where p.object_path = new.object_path and p.id <> new.id) then
    raise exception 'Upload already registered';
  end if;
  with removed as (
    delete from public.guest_id_proofs p where p.recipient_id = target and p.id <> new.id
    returning p.object_path
  )
  insert into public.id_upload_cleanup(uploader_id, object_path)
    select coalesce(auth.uid(), new.uploader_id), object_path from removed
    on conflict (object_path) do nothing;
  return new;
end
$$;
revoke all on function public.enforce_single_guest_id() from public, anon, authenticated;
drop trigger if exists single_guest_id on public.guest_id_proofs;
create trigger single_guest_id before insert or update of guest_id, party_member_id
  on public.guest_id_proofs for each row execute function public.enforce_single_guest_id();

-- Permit deletion of queued, superseded objects only. This policy does not
-- grant guests permission to download or list anyone else's documents.
create or replace function public.can_clean_superseded_id(p_path text)
returns boolean language sql stable security definer set search_path = pg_catalog, public as $$
  select auth.uid() is not null and exists (
    select 1 from public.id_upload_cleanup c where c.object_path = p_path
      and (c.uploader_id = auth.uid() or public.can_review_guest_ids())
  ) and not exists (select 1 from public.guest_id_proofs p where p.object_path = p_path)
$$;
revoke all on function public.can_clean_superseded_id(text) from public, anon;
grant execute on function public.can_clean_superseded_id(text) to authenticated;
create policy "Delete queued superseded guest IDs" on storage.objects for delete to authenticated
  using (bucket_id = 'guest-id-proofs' and public.can_clean_superseded_id(name));
create policy "Select queued IDs for deletion only" on storage.objects for select to authenticated
  using (bucket_id = 'guest-id-proofs' and storage.allow_only_operation('object.delete_many')
    and public.can_clean_superseded_id(name));

create or replace function public.my_pending_id_cleanup()
returns setof text language sql stable security definer set search_path = pg_catalog, public as $$
  select object_path from public.id_upload_cleanup where uploader_id = auth.uid()
    and not exists (select 1 from public.guest_id_proofs p where p.object_path = id_upload_cleanup.object_path)
$$;
create or replace function public.confirm_my_id_cleanup(p_paths text[])
returns void language sql security definer set search_path = pg_catalog, public as $$
  delete from public.id_upload_cleanup c where c.uploader_id = auth.uid() and c.object_path = any(p_paths)
    and not exists (select 1 from storage.objects o where o.bucket_id = 'guest-id-proofs' and o.name = c.object_path)
$$;
create or replace function public.hotel_pending_id_cleanup()
returns setof text language sql stable security definer set search_path = pg_catalog, public as $$
  select c.object_path from public.id_upload_cleanup c where public.can_review_guest_ids()
    and not exists (select 1 from public.guest_id_proofs p where p.object_path = c.object_path)
$$;
create or replace function public.hotel_confirm_id_cleanup(p_paths text[])
returns void language sql security definer set search_path = pg_catalog, public as $$
  delete from public.id_upload_cleanup c where public.can_review_guest_ids() and c.object_path = any(p_paths)
    and not exists (select 1 from storage.objects o where o.bucket_id = 'guest-id-proofs' and o.name = c.object_path)
$$;
revoke all on function public.hotel_pending_id_cleanup(), public.hotel_confirm_id_cleanup(text[]) from public, anon;
grant execute on function public.hotel_pending_id_cleanup(), public.hotel_confirm_id_cleanup(text[]) to authenticated;
commit;
