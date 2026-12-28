-- "starter" ideas: personal, seasonal post ideas the app suggests so a week is not all news.
alter table public.ideas drop constraint if exists ideas_input_type_check;
alter table public.ideas add constraint ideas_input_type_check
  check (input_type in ('thought', 'learning_note', 'trending', 'event', 'starter'));
