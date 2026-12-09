-- Guest roster and RSVP fields. Guest rows are imported privately into Supabase;
-- names and contact details are never committed to this repository.
create table if not exists public.guest_list (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(btrim(first_name)) between 1 and 80),
  last_name text not null check (char_length(btrim(last_name)) between 1 and 80),
  display_name text generated always as (btrim(first_name) || ' ' || btrim(last_name)) stored,
  rsvp_whatsapp_number text,
  rsvp_attending boolean,
  rsvp_guest_names text[] not null default '{}',
  rsvp_submitted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint guest_list_rsvp_phone_valid check (
    rsvp_whatsapp_number is null or (
      char_length(btrim(rsvp_whatsapp_number)) between 8 and 24
      and rsvp_whatsapp_number ~ '^[+0-9() -]+$'
      and regexp_replace(rsvp_whatsapp_number, '[^0-9]', '', 'g') ~ '^[0-9]{7,18}$'
    )
  ),
  constraint guest_list_rsvp_names_valid check (public.rsvp_names_are_valid(rsvp_guest_names)),
  constraint guest_list_rsvp_attendance_valid check (
    rsvp_attending is null or rsvp_attending = (cardinality(rsvp_guest_names) > 0)
  ),
  constraint guest_list_rsvp_fields_valid check (
    (rsvp_attending is null and rsvp_whatsapp_number is null and rsvp_submitted_at is null)
    or (rsvp_attending is not null and rsvp_whatsapp_number is not null and rsvp_submitted_at is not null)
  )
);

create unique index if not exists guest_list_first_last_unique_idx
  on public.guest_list (lower(btrim(first_name)), lower(btrim(last_name)));

alter table public.guest_list enable row level security;
revoke all on table public.guest_list from anon, authenticated;
grant select on table public.guest_list to authenticated;

-- Keep the roster private; only the organiser can read it directly.
create or replace function public.is_wedding_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'mgyanchandani@gmail.com'
$$;
revoke all on function public.is_wedding_admin() from public, anon;
grant execute on function public.is_wedding_admin() to authenticated;

drop policy if exists "Wedding admin may view guest list" on public.guest_list;
create policy "Wedding admin may view guest list"
  on public.guest_list for select to authenticated
  using (public.is_wedding_admin());

create or replace function public.lookup_wedding_guest(p_first_name text, p_last_name text)
returns table (id uuid, first_name text, last_name text, display_name text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select guest.id, guest.first_name, guest.last_name, guest.display_name
  from public.guest_list as guest
  where lower(btrim(guest.first_name)) = lower(btrim(coalesce(p_first_name, '')))
    and lower(btrim(guest.last_name)) = lower(btrim(coalesce(p_last_name, '')))
  limit 1
$$;
revoke all on function public.lookup_wedding_guest(text, text) from public;
grant execute on function public.lookup_wedding_guest(text, text) to anon, authenticated;

create or replace function public.submit_guest_rsvp(
  p_first_name text,
  p_last_name text,
  p_whatsapp_number text,
  p_attending boolean,
  p_guest_names text[]
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_first_name is null or p_last_name is null or p_attending is null or p_guest_names is null then
    return false;
  end if;
  if char_length(btrim(p_whatsapp_number)) not between 8 and 24
    or p_whatsapp_number !~ '^[+0-9() -]+$'
    or regexp_replace(p_whatsapp_number, '[^0-9]', '', 'g') !~ '^[0-9]{7,18}$'
    or not public.rsvp_names_are_valid(p_guest_names)
    or p_attending <> (cardinality(p_guest_names) > 0) then
    return false;
  end if;

  update public.guest_list as guest
  set rsvp_whatsapp_number = btrim(p_whatsapp_number),
      rsvp_attending = p_attending,
      rsvp_guest_names = p_guest_names,
      rsvp_submitted_at = now()
  where lower(btrim(guest.first_name)) = lower(btrim(p_first_name))
    and lower(btrim(guest.last_name)) = lower(btrim(p_last_name))
    and (not p_attending or p_guest_names @> array[guest.display_name]);
  return found;
end
$$;
revoke all on function public.submit_guest_rsvp(text, text, text, boolean, text[]) from public;
grant execute on function public.submit_guest_rsvp(text, text, text, boolean, text[]) to anon, authenticated;

-- Admin tools can read roster responses and moderate guest chat / live updates.
grant delete on table public.chat_messages to authenticated;
grant insert, delete on table public.live_updates to authenticated;

drop policy if exists "Wedding admin may moderate guest posts" on public.chat_messages;
create policy "Wedding admin may moderate guest posts"
  on public.chat_messages for delete to authenticated
  using (public.is_wedding_admin());

drop policy if exists "Wedding admin may publish live updates" on public.live_updates;
create policy "Wedding admin may publish live updates"
  on public.live_updates for insert to authenticated
  with check (public.is_wedding_admin());

drop policy if exists "Wedding admin may remove live updates" on public.live_updates;
create policy "Wedding admin may remove live updates"
  on public.live_updates for delete to authenticated
  using (public.is_wedding_admin());
