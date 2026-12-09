alter table public.chat_messages
  drop constraint if exists chat_messages_message_kind_check;

alter table public.chat_messages
  add constraint chat_messages_message_kind_check
  check (message_kind in ('chat', 'looking_for', 'pledge'));
