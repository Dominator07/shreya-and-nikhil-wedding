-- Keep the updated event label consistent in saved guest chat messages.
alter table public.chat_messages
  drop constraint if exists chat_messages_event_name_check;

update public.chat_messages
set event_name = 'Celebratory Dinner'
where event_name = 'Party night';

alter table public.chat_messages
  add constraint chat_messages_event_name_check
  check (
    event_name in (
      'All celebrations',
      'Haldi',
      'Sangeet',
      'Wedding ceremony, lunch & reception',
      'Celebratory Dinner'
    )
  );
