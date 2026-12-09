create or replace function public.rsvp_names_are_valid(names text[])
returns boolean
language sql
immutable
parallel safe
set search_path = pg_catalog, public
as $$
  select cardinality(names) <= 10
    and coalesce((select bool_and(name is not null and char_length(btrim(name)) between 2 and 120) from unnest(names) as item(name)), true)
$$;

revoke all on function public.rsvp_names_are_valid(text[]) from public;
grant execute on function public.rsvp_names_are_valid(text[]) to anon, authenticated;

create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null check (char_length(btrim(contact_name)) between 2 and 120),
  whatsapp_number text not null check (char_length(btrim(whatsapp_number)) between 8 and 24 and whatsapp_number ~ '^[+0-9() -]+$' and regexp_replace(whatsapp_number, '[^0-9]', '', 'g') ~ '^[0-9]{7,18}$'),
  attending boolean not null,
  guest_names text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint rsvps_guest_names_valid check (public.rsvp_names_are_valid(guest_names)),
  constraint rsvps_attending_has_guests check (attending = (cardinality(guest_names) > 0))
);

alter table public.rsvps enable row level security;
revoke all on table public.rsvps from anon, authenticated;
grant insert on table public.rsvps to anon, authenticated;

create policy "Guests may submit an RSVP"
  on public.rsvps
  for insert
  to anon, authenticated
  with check (true);
