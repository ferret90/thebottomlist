-- Add a customizable display color to every player title.
alter table public.titles
  add column if not exists color text not null default '#ff9f40';

alter table public.titles
  drop constraint if exists titles_color_format;
alter table public.titles
  add constraint titles_color_format check (color ~ '^#[0-9A-Fa-f]{6}$');
