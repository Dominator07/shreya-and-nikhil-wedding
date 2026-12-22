-- Restrict organiser access to the existing email/password account.
create or replace function public.is_wedding_admin()
returns boolean language sql stable security definer set search_path = pg_catalog, public
as $$
  select coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'false'
    and lower(coalesce(auth.jwt() ->> 'email', '')) = 'mgyanchandani@gmail.com'
$$;
revoke all on function public.is_wedding_admin() from public, anon;
grant execute on function public.is_wedding_admin() to authenticated;
