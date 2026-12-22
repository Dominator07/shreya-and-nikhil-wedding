-- Private ID documents. Never make this bucket public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guest-id-proofs', 'guest-id-proofs', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.hotel_staff (
  email text primary key check (email = lower(btrim(email)) and position('@' in email) > 1)
);
alter table public.hotel_staff enable row level security;
revoke all on public.hotel_staff from anon, authenticated;

create or replace function public.can_review_guest_ids()
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$
  select coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'false'
    and (public.is_wedding_admin() or exists (
      select 1 from public.hotel_staff where email = lower(coalesce(auth.jwt() ->> 'email', ''))
    ))
$$;
revoke all on function public.can_review_guest_ids() from public, anon;
grant execute on function public.can_review_guest_ids() to authenticated;

create table if not exists public.guest_id_proofs (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null references public.guest_list(id) on delete cascade,
  uploader_id uuid not null,
  object_path text not null unique,
  display_filename text not null,
  room_number text,
  created_at timestamptz not null default now()
);
alter table public.guest_id_proofs enable row level security;
revoke all on public.guest_id_proofs from anon, authenticated;
grant select on public.guest_id_proofs to authenticated;
create policy "Hotel reviewers read ID records" on public.guest_id_proofs
  for select to authenticated using (public.can_review_guest_ids());

-- Each upload has a random path under the authenticated anonymous session.
-- Guests cannot read other uploads or overwrite existing objects.
create or replace function public.is_pending_guest_id(p_path text)
returns boolean language sql stable security definer
set search_path = pg_catalog, public
as $$ select not exists (select 1 from public.guest_id_proofs where object_path = p_path) $$;
revoke all on function public.is_pending_guest_id(text) from public, anon;
grant execute on function public.is_pending_guest_id(text) to authenticated;
create policy "Guest ID insert own objects" on storage.objects for insert to authenticated
  with check (bucket_id = 'guest-id-proofs' and (storage.foldername(name))[1] = auth.uid()::text
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true');
create policy "Hotel reviewers read ID objects" on storage.objects for select to authenticated
  using (bucket_id = 'guest-id-proofs' and public.can_review_guest_ids());
-- Failed uploads can be cleaned up by their uploader. Storage delete also needs select.
create policy "Guest ID read own temporary objects" on storage.objects for select to authenticated
  using (bucket_id = 'guest-id-proofs' and (storage.foldername(name))[1] = auth.uid()::text
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    and public.is_pending_guest_id(name));
create policy "Guest ID delete own temporary objects" on storage.objects for delete to authenticated
  using (bucket_id = 'guest-id-proofs' and (storage.foldername(name))[1] = auth.uid()::text
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    and public.is_pending_guest_id(name));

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
    or p_path !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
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

-- Resolve filenames from the current assignment so room changes are reflected.
create or replace function public.hotel_id_review_list()
returns table (id uuid, guest_name text, room_number text, object_path text, display_filename text, created_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public
as $$
  select p.id, g.display_name, a.room_number, p.object_path,
    regexp_replace(g.display_name, '[^[:alnum:] -]', '', 'g')
    || case when a.room_number is null then '' else '-' || regexp_replace(a.room_number, '[^[:alnum:]-]', '', 'g') end
    || '.' || split_part(p.object_path, '.', 2), p.created_at
  from public.guest_id_proofs p join public.guest_list g on g.id = p.guest_id
  left join public.guest_accommodations a on a.guest_id = p.guest_id
  where public.can_review_guest_ids()
  order by p.created_at desc
$$;
revoke all on function public.hotel_id_review_list() from public, anon;
grant execute on function public.hotel_id_review_list() to authenticated;

-- After verifying the hotel's actual staff email, the project owner can run:
-- insert into public.hotel_staff(email) values ('verified-hotel-email@example.com');
-- Remove access with: delete from public.hotel_staff where email = 'verified-hotel-email@example.com';
