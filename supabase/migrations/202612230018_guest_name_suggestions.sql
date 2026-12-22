begin;
-- Suggestions intentionally expose names only, never IDs, phone numbers or allocations.
create or replace function public.suggest_guest_names(p_query text)
returns setof text language sql stable security definer set search_path = pg_catalog, public as $$
  select distinct g.display_name from public.guest_list g
  where char_length(btrim(coalesce(p_query, ''))) between 2 and 80
    and (starts_with(lower(btrim(g.display_name)), lower(btrim(p_query)))
      or starts_with(lower(btrim(g.last_name)), lower(btrim(p_query))))
  order by g.display_name limit 10
$$;
revoke all on function public.suggest_guest_names(text) from public;
grant execute on function public.suggest_guest_names(text) to anon, authenticated;
commit;
