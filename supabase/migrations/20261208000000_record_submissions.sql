-- Player record submissions. New submissions are always pending review.
create table if not exists public.record_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  level_id bigint not null,
  level_name text not null,
  percent integer not null check (percent between 1 and 100),
  proof_url text not null,
  refresh_rate integer,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint record_submissions_level_name_length check (char_length(level_name) between 1 and 120),
  constraint record_submissions_proof_url_length check (char_length(proof_url) between 8 and 500),
  constraint record_submissions_refresh_rate check (refresh_rate is null or refresh_rate between 1 and 1000)
);

create index if not exists record_submissions_user_created_idx
  on public.record_submissions (user_id, created_at desc);

alter table public.record_submissions enable row level security;

drop policy if exists "Players can view their own submissions" on public.record_submissions;
create policy "Players can view their own submissions"
  on public.record_submissions for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Players can submit their own records" on public.record_submissions;
create policy "Players can submit their own records"
  on public.record_submissions for insert
  to authenticated
  with check (auth.uid() = user_id and status = 'pending');

grant select on public.record_submissions to authenticated;
grant insert (level_id, level_name, percent, proof_url, refresh_rate)
  on public.record_submissions to authenticated;
revoke update, delete on public.record_submissions from anon, authenticated;
