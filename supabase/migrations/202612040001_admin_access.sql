-- Admin access is restricted to the organiser's Supabase Auth email.
-- This function reads only the verified email claim from the signed-in JWT.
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

grant select on table public.rsvps to authenticated;
grant delete on table public.chat_messages to authenticated;
grant insert, delete on table public.live_updates to authenticated;

create policy "Wedding admin may review RSVPs"
  on public.rsvps for select to authenticated
  using (public.is_wedding_admin());

create policy "Wedding admin may moderate guest posts"
  on public.chat_messages for delete to authenticated
  using (public.is_wedding_admin());

create policy "Wedding admin may publish live updates"
  on public.live_updates for insert to authenticated
  with check (public.is_wedding_admin());

create policy "Wedding admin may remove live updates"
  on public.live_updates for delete to authenticated
  using (public.is_wedding_admin());
