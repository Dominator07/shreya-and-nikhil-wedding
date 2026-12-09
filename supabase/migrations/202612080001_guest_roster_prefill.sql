-- Extend the private guest roster with organiser-provided contact and stay
-- planning fields. Raw guest data is imported separately and is not committed.
alter table public.guest_list
  add column if not exists master_whatsapp_number text,
  add column if not exists guest_class text,
  add column if not exists stay_required text;

alter table public.guest_list
  drop constraint if exists guest_list_last_name_check;
alter table public.guest_list
  add constraint guest_list_last_name_check
    check (char_length(btrim(last_name)) <= 80),
  add constraint guest_list_stay_required_check
    check (stay_required is null or stay_required in ('Y', 'N', 'NA'));

-- A blank surname represents a single-name entry. The existing generated
-- display name may have trailing whitespace; return trimmed labels below.

create or replace function public.lookup_wedding_guest(p_first_name text, p_last_name text)
returns table (id uuid, first_name text, last_name text, display_name text)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select guest.id, guest.first_name, guest.last_name, btrim(guest.display_name)
  from public.guest_list as guest
  where lower(btrim(guest.first_name)) = lower(btrim(coalesce(p_first_name, '')))
    and lower(btrim(coalesce(guest.last_name, ''))) = lower(btrim(coalesce(p_last_name, '')))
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
  if p_first_name is null or p_attending is null or p_guest_names is null then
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
    and lower(btrim(coalesce(guest.last_name, ''))) = lower(btrim(coalesce(p_last_name, '')))
    and (not p_attending or p_guest_names @> array[btrim(guest.display_name)]);
  return found;
end
$$;
revoke all on function public.submit_guest_rsvp(text, text, text, boolean, text[]) from public;
grant execute on function public.submit_guest_rsvp(text, text, text, boolean, text[]) to anon, authenticated;

-- The caller already verifies the invitation name; this returns only that
-- guest's saved reply and their own prefilled contact number.
create or replace function public.get_guest_rsvp(p_first_name text, p_last_name text)
returns table (
  whatsapp_number text,
  attending boolean,
  guest_names text[],
  submitted_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(guest.rsvp_whatsapp_number, guest.master_whatsapp_number),
         guest.rsvp_attending,
         guest.rsvp_guest_names,
         guest.rsvp_submitted_at
  from public.guest_list as guest
  where lower(btrim(guest.first_name)) = lower(btrim(coalesce(p_first_name, '')))
    and lower(btrim(coalesce(guest.last_name, ''))) = lower(btrim(coalesce(p_last_name, '')))
  limit 1
$$;
revoke all on function public.get_guest_rsvp(text, text) from public;
grant execute on function public.get_guest_rsvp(text, text) to anon, authenticated;
