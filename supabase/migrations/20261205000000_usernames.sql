-- Username support for The Bottom List.
-- Usernames are stored in lowercase and are unique. Existing email-only accounts
-- receive a profile row with a NULL username and can continue using email login.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (
    username is null or username ~ '^[a-z0-9_]{3,20}$'
  )
);

alter table public.profiles enable row level security;

-- Usernames are public profile identifiers; email addresses are never stored here.
drop policy if exists "Usernames are publicly readable" on public.profiles;
create policy "Usernames are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- Writes are performed only by this trigger (or trusted server-side code).
revoke insert, update, delete on public.profiles from anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
begin
  requested_username := lower(nullif(trim(new.raw_user_meta_data ->> 'username'), ''));

  insert into public.profiles (id, username)
  values (new.id, requested_username);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Keep a profile row for accounts created before this migration.
insert into public.profiles (id, username)
select id, null
from auth.users
on conflict (id) do nothing;
