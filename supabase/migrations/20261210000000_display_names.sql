-- Separate public display names from unique login usernames.
alter table public.profiles
  add column if not exists display_name text not null default '';

alter table public.profiles
  drop constraint if exists profiles_display_name_length,
  add constraint profiles_display_name_length
    check (char_length(display_name) <= 32);

grant update (display_name)
  on table public.profiles to authenticated;
