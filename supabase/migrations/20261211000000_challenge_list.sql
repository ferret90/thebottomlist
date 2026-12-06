-- Separate Challenge List levels and player submissions.
create table if not exists public.challenge_levels (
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
alter table public.challenge_levels enable row level security;

drop policy if exists "Challenge levels are publicly readable" on public.challenge_levels;
create policy "Challenge levels are publicly readable"
  on public.challenge_levels for select to anon, authenticated using (true);
drop policy if exists "Admins can manage challenge levels" on public.challenge_levels;
create policy "Admins can manage challenge levels"
  on public.challenge_levels for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.challenge_levels to anon, authenticated;
grant insert, update, delete on public.challenge_levels to authenticated;

create table if not exists public.challenge_record_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  level_id bigint not null,
  level_name text not null,
  percent integer not null check (percent between 1 and 100),
  proof_url text not null,
  refresh_rate integer,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint challenge_record_submissions_level_name_length check (char_length(level_name) between 1 and 120),
  constraint challenge_record_submissions_proof_url_length check (char_length(proof_url) between 8 and 500),
  constraint challenge_record_submissions_refresh_rate check (refresh_rate is null or refresh_rate between 1 and 1000)
);
create index if not exists challenge_record_submissions_user_created_idx
  on public.challenge_record_submissions (user_id, created_at desc);
alter table public.challenge_record_submissions enable row level security;

drop policy if exists "Players can view their own challenge submissions" on public.challenge_record_submissions;
create policy "Players can view their own challenge submissions"
  on public.challenge_record_submissions for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Players can submit their own challenge records" on public.challenge_record_submissions;
create policy "Players can submit their own challenge records"
  on public.challenge_record_submissions for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');
drop policy if exists "Admins can view all challenge submissions" on public.challenge_record_submissions;
create policy "Admins can view all challenge submissions"
  on public.challenge_record_submissions for select to authenticated
  using (public.is_admin());
grant select on public.challenge_record_submissions to authenticated;
grant insert (level_id, level_name, percent, proof_url, refresh_rate)
  on public.challenge_record_submissions to authenticated;
revoke update, delete on public.challenge_record_submissions from anon, authenticated;

create or replace function public.review_challenge_record_submission(submission_id uuid, decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.challenge_record_submissions%rowtype;
  player_name text;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if decision not in ('approved', 'rejected') then raise exception 'Invalid review decision'; end if;

  select * into item
  from public.challenge_record_submissions
  where id = submission_id and status = 'pending'
  for update;
  if not found then raise exception 'Submission not found or already reviewed'; end if;

  if decision = 'approved' then
    select username into player_name from public.profiles where id = item.user_id;
    update public.challenge_levels
    set records = records || jsonb_build_array(jsonb_build_object(
      'user', coalesce(player_name, 'Player'),
      'link', item.proof_url,
      'percent', item.percent,
      'hz', item.refresh_rate
    )),
    updated_at = now()
    where id = item.level_id;
    if not found then raise exception 'The submitted challenge no longer exists'; end if;
  end if;

  update public.challenge_record_submissions set status = decision where id = submission_id;
end;
$$;
revoke all on function public.review_challenge_record_submission(uuid, text) from public;
grant execute on function public.review_challenge_record_submission(uuid, text) to authenticated;
