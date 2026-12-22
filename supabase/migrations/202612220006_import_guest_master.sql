-- Admin-only, atomic import. Existing IDs, RSVPs, documents and check-ins are retained.
create or replace function public.import_wedding_guest_roster(p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  item jsonb;
  v_first text;
  v_last text;
  v_phone text;
  v_type text;
  v_property text;
  v_room text;
  v_id uuid;
  inserted_count integer := 0;
  updated_count integer := 0;
begin
  if not public.is_wedding_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5000
    then raise exception 'Invalid roster size'; end if;
  if exists (
    select 1 from jsonb_array_elements(p_rows) x
    group by lower(btrim(x->>'first_name')), lower(btrim(coalesce(x->>'last_name', '')))
    having count(*) > 1
  ) then raise exception 'Duplicate guest names in file'; end if;

  for item in select value from jsonb_array_elements(p_rows) loop
    v_first := btrim(coalesce(item->>'first_name', ''));
    v_last := btrim(coalesce(item->>'last_name', ''));
    v_phone := nullif(btrim(item->>'whatsapp'), '');
    v_type := nullif(btrim(item->>'property_type'), '');
    v_property := nullif(btrim(item->>'property_name'), '');
    v_room := nullif(btrim(item->>'room_number'), '');
    if char_length(v_first) not between 1 and 80 or char_length(v_last) > 80
      or (v_phone is not null and (char_length(v_phone) not between 8 and 24
        or v_phone !~ '^[+0-9() -]+$' or regexp_replace(v_phone, '[^0-9]', '', 'g') !~ '^[0-9]{7,18}$'))
      or (v_type is not null and v_type not in ('main_hotel', 'villa'))
      or (v_type is null and (v_property is not null or v_room is not null))
      or (v_type is not null and (v_property is null or char_length(v_property) not between 2 and 120))
      or (v_type = 'main_hotel' and (v_room is null or char_length(v_room) > 20))
      or (v_type = 'villa' and v_room is not null)
      then raise exception 'Invalid guest row'; end if;

    select id into v_id from public.guest_list
      where lower(btrim(first_name)) = lower(v_first) and lower(btrim(last_name)) = lower(v_last)
      for update;
    if v_id is null then
      insert into public.guest_list(first_name, last_name, master_whatsapp_number)
        values (v_first, v_last, v_phone) returning id into v_id;
      inserted_count := inserted_count + 1;
    else
      update public.guest_list set master_whatsapp_number = coalesce(v_phone, master_whatsapp_number) where id = v_id;
      updated_count := updated_count + 1;
    end if;
    if v_type is not null then
      insert into public.guest_accommodations(guest_id, property_type, property_name, room_number, updated_at)
        values (v_id, v_type, v_property, v_room, now())
        on conflict (guest_id) do update set property_type = excluded.property_type,
          property_name = excluded.property_name, room_number = excluded.room_number, updated_at = now();
    end if;
  end loop;
  return jsonb_build_object('inserted', inserted_count, 'updated', updated_count);
end
$$;
revoke all on function public.import_wedding_guest_roster(jsonb) from public, anon;
grant execute on function public.import_wedding_guest_roster(jsonb) to authenticated;
