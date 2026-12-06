-- Clan system: one clan per account, public or invite-only membership.
create table if not exists public.clans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 32),
  tag text not null check (tag ~ '^[A-Z0-9]{2,6}$'),
  description text not null default '' check (char_length(description) <= 240),
  is_public boolean not null default true,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clan_members (
  clan_id uuid not null references public.clans(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (clan_id, user_id)
);

create table if not exists public.clan_invites (
  id uuid primary key default gen_random_uuid(),
  clan_id uuid not null references public.clans(id) on delete cascade,
  code text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  uses integer not null default 0,
  max_uses integer not null default 20 check (max_uses between 1 and 100),
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);

create index if not exists clan_members_clan_id_idx on public.clan_members(clan_id);
create index if not exists clan_invites_code_idx on public.clan_invites(code);

alter table public.clans enable row level security;
alter table public.clan_members enable row level security;
alter table public.clan_invites enable row level security;

create or replace function public.can_view_clan(target_clan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.clans c
    where c.id = target_clan_id
      and (c.is_public or exists (
        select 1 from public.clan_members cm
        where cm.clan_id = c.id and cm.user_id = (select auth.uid())
      ))
  );
$$;
revoke all on function public.can_view_clan(uuid) from public;
grant execute on function public.can_view_clan(uuid) to anon, authenticated;

drop policy if exists "Public clans and own clan are visible" on public.clans;
create policy "Public clans and own clan are visible"
  on public.clans for select to anon, authenticated
  using (public.can_view_clan(id));

drop policy if exists "Public clan rosters and own clan are visible" on public.clan_members;
create policy "Public clan rosters and own clan are visible"
  on public.clan_members for select to anon, authenticated
  using (public.can_view_clan(clan_id));

grant select on public.clans, public.clan_members to anon, authenticated;
revoke all on public.clan_invites from anon, authenticated;

create or replace function public.create_clan(
  clan_name text,
  clan_tag text,
  clan_description text default '',
  clan_is_public boolean default true
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_clan_id uuid;
  clean_name text := btrim(coalesce(clan_name, ''));
  clean_tag text := upper(btrim(coalesce(clan_tag, '')));
begin
  if auth.uid() is null then raise exception 'You must be logged in to create a clan'; end if;
  if exists (select 1 from public.clan_members where user_id = auth.uid()) then
    raise exception 'You are already in a clan. Leave it before creating another.';
  end if;
  if char_length(clean_name) not between 3 and 32 then raise exception 'Clan names must be 3–32 characters'; end if;
  if clean_tag !~ '^[A-Z0-9]{2,6}$' then raise exception 'Clan tags must be 2–6 letters or numbers'; end if;
  if char_length(coalesce(clan_description, '')) > 240 then raise exception 'Clan descriptions must be 240 characters or fewer'; end if;

  insert into public.clans (name, tag, description, is_public, owner_id)
  values (clean_name, clean_tag, btrim(coalesce(clan_description, '')), coalesce(clan_is_public, true), auth.uid())
  returning id into new_clan_id;

  insert into public.clan_members (clan_id, user_id, role)
  values (new_clan_id, auth.uid(), 'owner');
  return new_clan_id;
end;
$$;

create or replace function public.join_public_clan(target_clan_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'You must be logged in to join a clan'; end if;
  if exists (select 1 from public.clan_members where user_id = auth.uid()) then
    raise exception 'You are already in a clan';
  end if;
  if not exists (select 1 from public.clans where id = target_clan_id and is_public) then
    raise exception 'This clan is not open to public joining';
  end if;
  insert into public.clan_members (clan_id, user_id, role) values (target_clan_id, auth.uid(), 'member');
end;
$$;

create or replace function public.join_clan_invite(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_row public.clan_invites%rowtype;
begin
  if auth.uid() is null then raise exception 'You must be logged in to join a clan'; end if;
  if exists (select 1 from public.clan_members where user_id = auth.uid()) then
    raise exception 'You are already in a clan';
  end if;
  select * into invite_row from public.clan_invites
    where code = upper(btrim(invite_code))
    for update;
  if not found or invite_row.expires_at <= now() or invite_row.uses >= invite_row.max_uses then
    raise exception 'This invite code is invalid, expired, or full';
  end if;
  insert into public.clan_members (clan_id, user_id, role)
    values (invite_row.clan_id, auth.uid(), 'member');
  update public.clan_invites set uses = uses + 1 where id = invite_row.id;
  return invite_row.clan_id;
end;
$$;

create or replace function public.create_clan_invite()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_clan_id uuid;
  new_code text;
begin
  select clan_id into my_clan_id from public.clan_members
    where user_id = auth.uid() and role = 'owner';
  if my_clan_id is null then raise exception 'Only the clan owner can create invites'; end if;
  new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.clan_invites (clan_id, code, created_by)
    values (my_clan_id, new_code, auth.uid());
  return new_code;
end;
$$;

create or replace function public.update_my_clan(
  new_name text,
  new_tag text,
  new_description text,
  new_is_public boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_clan_id uuid;
  clean_name text := btrim(coalesce(new_name, ''));
  clean_tag text := upper(btrim(coalesce(new_tag, '')));
begin
  select clan_id into my_clan_id from public.clan_members
    where user_id = auth.uid() and role = 'owner';
  if my_clan_id is null then raise exception 'Only the clan owner can edit clan settings'; end if;
  if char_length(clean_name) not between 3 and 32 then raise exception 'Clan names must be 3–32 characters'; end if;
  if clean_tag !~ '^[A-Z0-9]{2,6}$' then raise exception 'Clan tags must be 2–6 letters or numbers'; end if;
  if char_length(coalesce(new_description, '')) > 240 then raise exception 'Clan descriptions must be 240 characters or fewer'; end if;
  update public.clans set name = clean_name, tag = clean_tag,
    description = btrim(coalesce(new_description, '')),
    is_public = coalesce(new_is_public, true), updated_at = now()
    where id = my_clan_id;
end;
$$;

create or replace function public.leave_clan()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.clan_members where user_id = auth.uid() and role = 'owner') then
    raise exception 'Clan owners must delete their clan before leaving';
  end if;
  delete from public.clan_members where user_id = auth.uid();
end;
$$;

create or replace function public.delete_my_clan()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  my_clan_id uuid;
begin
  select clan_id into my_clan_id from public.clan_members
    where user_id = auth.uid() and role = 'owner';
  if my_clan_id is null then raise exception 'Only the clan owner can delete this clan'; end if;
  delete from public.clans where id = my_clan_id;
end;
$$;

revoke all on function public.create_clan(text, text, text, boolean) from public;
revoke all on function public.join_public_clan(uuid) from public;
revoke all on function public.join_clan_invite(text) from public;
revoke all on function public.create_clan_invite() from public;
revoke all on function public.update_my_clan(text, text, text, boolean) from public;
revoke all on function public.leave_clan() from public;
revoke all on function public.delete_my_clan() from public;

grant execute on function public.create_clan(text, text, text, boolean) to authenticated;
grant execute on function public.join_public_clan(uuid) to authenticated;
grant execute on function public.join_clan_invite(text) to authenticated;
grant execute on function public.create_clan_invite() to authenticated;
grant execute on function public.update_my_clan(text, text, text, boolean) to authenticated;
grant execute on function public.leave_clan() to authenticated;
grant execute on function public.delete_my_clan() to authenticated;
