-- Guest Side is optional for existing guests until the organisers classify them.
begin;
alter table public.guest_list add column if not exists guest_side text;
alter table public.guest_list drop constraint if exists guest_list_guest_side_check;
alter table public.guest_list add constraint guest_list_guest_side_check
  check (guest_side is null or guest_side in ('bride','groom','artist'));

create or replace function public.admin_set_guest_side(p_id uuid, p_side text)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_wedding_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
  if p_side is not null and p_side not in ('bride','groom','artist') then raise exception 'Invalid guest side'; end if;
  update public.guest_list set guest_side = p_side where id = p_id;
  if not found then raise exception 'Guest not found'; end if;
end
$$;
revoke all on function public.admin_set_guest_side(uuid,text) from public, anon;
grant execute on function public.admin_set_guest_side(uuid,text) to authenticated;

create or replace function public.import_wedding_guest_roster_v3(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare item jsonb; result jsonb; side text; guest uuid;
begin
  if not public.is_wedding_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5000
    then raise exception 'Invalid roster size'; end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    side := nullif(lower(btrim(item->>'guest_side')), '');
    if side is not null and side not in ('bride','groom','artist') then raise exception 'Invalid guest side'; end if;
  end loop;
  result := public.import_wedding_guest_roster_v2(p_rows);
  for item in select value from jsonb_array_elements(p_rows) loop
    if item ? 'guest_side' and nullif(item->>'member_id','') is null then
      select id into guest from public.guest_list
        where lower(btrim(first_name)) = lower(btrim(item->>'first_name'))
          and lower(btrim(last_name)) = lower(btrim(coalesce(item->>'last_name','')));
      if guest is not null then
        perform public.admin_set_guest_side(guest, nullif(lower(btrim(item->>'guest_side')), ''));
      end if;
    end if;
  end loop;
  return result;
end
$$;
revoke all on function public.import_wedding_guest_roster_v3(jsonb) from public, anon;
grant execute on function public.import_wedding_guest_roster_v3(jsonb) to authenticated;

create or replace function public.hotel_guest_sides()
returns table (person_id uuid, guest_side text)
language sql stable security definer set search_path = pg_catalog, public as $$
  select id, guest_side from public.guest_list where public.can_review_guest_ids()
$$;
revoke all on function public.hotel_guest_sides() from public, anon;
grant execute on function public.hotel_guest_sides() to authenticated;
create or replace function public.admin_update_master_guest_v3(
  p_id uuid, p_first text, p_last text, p_phone text, p_type text, p_property text, p_room text, p_side text
) returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.admin_update_master_guest(p_id, p_first, p_last, p_phone, p_type, p_property, p_room);
  perform public.admin_set_guest_side(p_id, p_side);
end
$$;
revoke all on function public.admin_update_master_guest_v3(uuid,text,text,text,text,text,text,text) from public, anon;
grant execute on function public.admin_update_master_guest_v3(uuid,text,text,text,text,text,text,text) to authenticated;
commit;
