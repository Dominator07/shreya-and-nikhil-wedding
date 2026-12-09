-- Let organisers choose whether the couple's Instagram links appear on Our Story.
insert into public.wedding_settings (key, bool_value)
values ('story_instagram_links_visible', false)
on conflict (key) do nothing;
