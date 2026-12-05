-- Secure admin roles, database-backed Main List, and moderation.
create table if not exists public.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admin_roles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Admins can view admin roles" on public.admin_roles;
create policy "Admins can view admin roles"
  on public.admin_roles for select to authenticated
  using (public.is_admin());
grant select on public.admin_roles to authenticated;

-- Give the existing account named exactly "test" the initial admin role.
insert into public.admin_roles (user_id)
select id from public.profiles where lower(username) = 'test'
on conflict (user_id) do nothing;

-- Admins may grant/revoke admin access. The final admin cannot remove themselves.
create or replace function public.set_admin_role(target_user_id uuid, make_admin boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if make_admin then
    insert into public.admin_roles (user_id)
    values (target_user_id)
    on conflict (user_id) do nothing;
  else
    if target_user_id = auth.uid()
      and (select count(*) from public.admin_roles) <= 1 then
      raise exception 'The last admin cannot remove their own access';
    end if;
    delete from public.admin_roles where user_id = target_user_id;
  end if;
end;
$$;
revoke all on function public.set_admin_role(uuid, boolean) from public;
grant execute on function public.set_admin_role(uuid, boolean) to authenticated;

-- Store list entries in Supabase so admins can edit them without changing JSON files.
create table if not exists public.levels (
  id bigint primary key,
  position integer not null default 0,
  name text not null check (char_length(name) between 1 and 120),
  author text not null default '',
  creators jsonb not null default '[]'::jsonb,
  verifier text not null default '',
  verification text not null default '',
  percent_to_qualify integer not null default 100 check (percent_to_qualify between 1 and 100),
  password text not null default 'Free to Copy',
  records jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.levels enable row level security;

drop policy if exists "Levels are publicly readable" on public.levels;
create policy "Levels are publicly readable"
  on public.levels for select to anon, authenticated using (true);
drop policy if exists "Admins can manage levels" on public.levels;
create policy "Admins can manage levels"
  on public.levels for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.levels to anon, authenticated;
grant insert, update, delete on public.levels to authenticated;

insert into public.levels (id, position, name, author, creators, verifier, verification, percent_to_qualify, password, records)
values
(153419299, 0, 'Ephesus', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/fdQS6naxlQE?si=7pz7pZfJVU4FCZNV', 100, 'Free to Copy', '[]'::jsonb),
(150034900, 1, 'Stubby Clop', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/sJl5mTY49ks', 82, 'Free to Copy', '[]'::jsonb),
(152994068, 2, 'Last Dance', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/EEdfhC-uKgE?si=2236juYIngytP8bc', 100, 'Free to Copy', '[]'::jsonb),
(136419521, 3, 'Purgatory', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/KOisatTog7s?si=c4OGIRA2dFwTwY8P', 100, 'Free to Copy', '[]'::jsonb),
(153060448, 4, 'Droplets', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/fYHlTIoKqLQ?si=ygZJ6jrDMuvszIGF', 100, 'Free to Copy', '[]'::jsonb),
(152009312, 5, 'Lucid', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/cmSOa9a2gPc?si=rMCb4yLCACu5Pl7n', 100, 'Free to Copy', '[{"user":"cosmical","link":"https://youtu.be/M4_q-OdxsnY","percent":100,"hz":360}]'::jsonb),
(151689424, 6, 'Defeated', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/Ss6HfdhgTG4?si=gRKh1C1TGXwHKlur', 100, 'Free to Copy', '[]'::jsonb),
(134506692, 7, 'Acidic Amalgamation', 'ivovan7', '["ivovan7"]'::jsonb, 'ivovan7', 'https://youtu.be/d-xS5N5AsYk?si=kqcPa4JP9ZrpLmO4', 100, 'Free to Copy', '[{"user":"CoolSmile64","link":"https://youtu.be/ep_ERgfGwbk?si=L45zcENGH7BQ5Ye6","percent":100,"hz":480}]'::jsonb),
(151531980, 8, 'Omnium', 'STUBBY', '["STUBBY"]'::jsonb, 'STUBBY', 'https://youtu.be/oj5u-cr_HeQ?si=ArwDTQBIwlDoF_uOc', 100, 'Free to Copy', '[{"user":"cosmical","link":"https://youtu.be/AwGdL2RSzEg","percent":100,"hz":360}]'::jsonb)
on conflict (id) do nothing;

-- Admin-only review access and atomic approval into the public level records.
drop policy if exists "Admins can view all submissions" on public.record_submissions;
create policy "Admins can view all submissions"
  on public.record_submissions for select to authenticated
  using (public.is_admin());
drop policy if exists "Admins can update submissions" on public.record_submissions;
create policy "Admins can update submissions"
  on public.record_submissions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant update (status) on public.record_submissions to authenticated;

create or replace function public.review_record_submission(submission_id uuid, decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.record_submissions%rowtype;
  player_name text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;
  if decision not in ('approved', 'rejected') then
    raise exception 'Invalid review decision';
  end if;

  select * into item
  from public.record_submissions
  where id = submission_id and status = 'pending'
  for update;

  if not found then
    raise exception 'Submission not found or already reviewed';
  end if;

  if decision = 'approved' then
    select username into player_name from public.profiles where id = item.user_id;
    update public.levels
    set records = records || jsonb_build_array(jsonb_build_object(
      'user', coalesce(player_name, 'Player'),
      'link', item.proof_url,
      'percent', item.percent,
      'hz', item.refresh_rate
    )),
    updated_at = now()
    where id = item.level_id;

    if not found then
      raise exception 'The submitted level no longer exists';
    end if;
  end if;

  update public.record_submissions
  set status = decision
  where id = submission_id;
end;
$$;
revoke all on function public.review_record_submission(uuid, text) from public;
grant execute on function public.review_record_submission(uuid, text) to authenticated;
