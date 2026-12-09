create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 2 and 100),
  relationship text not null default 'Guest' check (char_length(btrim(relationship)) between 2 and 100),
  message text not null check (char_length(btrim(message)) between 2 and 1000),
  message_kind text not null default 'chat' check (message_kind in ('chat', 'looking_for')),
  event_name text not null default 'All celebrations' check (
    event_name in (
      'All celebrations',
      'Haldi',
      'Sangeet',
      'Wedding ceremony, lunch & reception',
      'Party night'
    )
  ),
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_created_at_idx
  on public.chat_messages (created_at desc);

alter table public.chat_messages enable row level security;
revoke all on table public.chat_messages from anon, authenticated;
grant select, insert on table public.chat_messages to anon, authenticated;

create policy "Guests may read chat messages"
  on public.chat_messages
  for select
  to anon, authenticated
  using (true);

create policy "Guests may post chat messages"
  on public.chat_messages
  for insert
  to anon, authenticated
  with check (true);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'chat_messages'
    ) then
    execute 'alter publication supabase_realtime add table public.chat_messages';
  end if;
end
$$;
