-- Return the signed-in-by-invitation guest's saved RSVP without exposing the
-- guest_list table to anonymous browser queries.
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
  select guest.rsvp_whatsapp_number,
         guest.rsvp_attending,
         guest.rsvp_guest_names,
         guest.rsvp_submitted_at
  from public.guest_list as guest
  where lower(btrim(guest.first_name)) = lower(btrim(coalesce(p_first_name, '')))
    and lower(btrim(guest.last_name)) = lower(btrim(coalesce(p_last_name, '')))
    and guest.rsvp_submitted_at is not null
  limit 1
$$;

revoke all on function public.get_guest_rsvp(text, text) from public;
grant execute on function public.get_guest_rsvp(text, text) to anon, authenticated;
