alter table public.chat_messages
  add column if not exists relationship text not null default 'Guest';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chat_messages_relationship_valid'
      and conrelid = 'public.chat_messages'::regclass
  ) then
    alter table public.chat_messages
      add constraint chat_messages_relationship_valid
      check (char_length(btrim(relationship)) between 2 and 100);
  end if;
end
$$;
