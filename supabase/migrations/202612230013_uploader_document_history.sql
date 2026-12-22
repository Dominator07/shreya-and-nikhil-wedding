-- Anonymous upload sessions may see only their own submission receipts.
-- No document contents or other guests' records are exposed.
begin;
create or replace function public.my_prearrival_document_history()
returns table (id uuid, guest_name text, created_at timestamptz)
language sql stable security definer set search_path = pg_catalog, public as $$
  select p.id, coalesce(g.display_name, m.full_name,
    nullif(btrim(coalesce(p.submitted_first_name, '') || ' ' || coalesce(p.submitted_last_name, '')), ''), 'Guest'),
    p.created_at
  from public.guest_id_proofs p
  left join public.guest_list g on g.id = p.guest_id
  left join public.rsvp_party_members m on m.id = p.party_member_id
  where auth.uid() is not null
    and coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true'
    and p.uploader_id = auth.uid()
  order by p.created_at desc
$$;
revoke all on function public.my_prearrival_document_history() from public, anon;
grant execute on function public.my_prearrival_document_history() to authenticated;
commit;
