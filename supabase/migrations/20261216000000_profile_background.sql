-- Add an independently customizable background image to player profiles.
alter table public.profiles
  add column if not exists background_url text;

grant update (background_url)
  on table public.profiles to authenticated;
