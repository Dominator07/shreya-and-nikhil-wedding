create table if not exists public.live_updates (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);

alter table public.live_updates enable row level security;
revoke all on table public.live_updates from anon, authenticated;
grant select on table public.live_updates to anon, authenticated;

create policy "Guests may read celebration updates"
  on public.live_updates
  for select
  to anon, authenticated
  using (true);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'live_updates'
    ) then
    execute 'alter publication supabase_realtime add table public.live_updates';
  end if;
end
$$;
