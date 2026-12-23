-- Hotel staff may add a missing guest without changing existing records.
begin;
create or replace function public.hotel_add_guest(p_first text, p_last text, p_phone text default null)
returns uuid language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  f text := btrim(coalesce(p_first, ''));
  l text := btrim(coalesce(p_last, ''));
  phone text := nullif(btrim(p_phone), '');
  result uuid;
begin
  if auth.uid() is null or not public.can_review_guest_ids() then raise exception 'Access denied'; end if;
  if char_length(f) not between 1 and 80 or char_length(l) > 80
    or (phone is not null and (char_length(phone) not between 8 and 24
      or phone !~ '^[+0-9() -]+$' or regexp_replace(phone, '[^0-9]', '', 'g') !~ '^[0-9]{7,18}$'))
    then raise exception 'Invalid guest details'; end if;
  insert into public.guest_list(first_name, last_name, master_whatsapp_number)
    values (f, l, phone) returning id into result;
  return result;
end
$$;
revoke all on function public.hotel_add_guest(text,text,text) from public, anon;
grant execute on function public.hotel_add_guest(text,text,text) to authenticated;
commit;
