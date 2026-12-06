-- In-app player notifications.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);
create index if not exists notifications_unread_idx on public.notifications(user_id) where read_at is null;
alter table public.notifications enable row level security;
drop policy if exists "Players can read their own notifications" on public.notifications;
create policy "Players can read their own notifications" on public.notifications for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Players can mark their own notifications read" on public.notifications;
create policy "Players can mark their own notifications read" on public.notifications for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, update (read_at) on public.notifications to authenticated;
revoke insert, delete on public.notifications from anon, authenticated;

create or replace function public.notify_record_submission_review()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'pending' and new.status in ('approved', 'rejected') then
    insert into public.notifications(user_id, type, title, message, link)
    values (new.user_id, 'submission_' || new.status,
      case when new.status = 'approved' then 'Record approved!' else 'Record submission reviewed' end,
      case when new.status = 'approved' then 'Your ' || new.level_name || ' record submission was approved.'
           else 'Your ' || new.level_name || ' record submission was not approved.' end,
      '/submit');
  end if;
  return new;
end;
$$;
drop trigger if exists notify_main_submission_review on public.record_submissions;
create trigger notify_main_submission_review after update of status on public.record_submissions for each row execute function public.notify_record_submission_review();
drop trigger if exists notify_challenge_submission_review on public.challenge_record_submissions;
create trigger notify_challenge_submission_review after update of status on public.challenge_record_submissions for each row execute function public.notify_record_submission_review();

create or replace function public.notify_achievement_award()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare achievement_name text;
begin
  select name into achievement_name from public.achievements where id = new.achievement_id;
  insert into public.notifications(user_id, type, title, message, link)
  values (new.user_id, 'achievement', 'Achievement unlocked!',
    'You earned "' || coalesce(achievement_name, 'an achievement') || '".', '/achievements');
  return new;
end;
$$;
drop trigger if exists notify_achievement_award on public.user_achievements;
create trigger notify_achievement_award after insert on public.user_achievements for each row execute function public.notify_achievement_award();

create or replace function public.notify_title_award()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare title_name text;
begin
  select name into title_name from public.titles where id = new.title_id;
  insert into public.notifications(user_id, type, title, message, link)
  values (new.user_id, 'title', 'New profile title!',
    'You have been awarded the "' || coalesce(title_name, 'new') || '" title.', '/profile');
  return new;
end;
$$;
drop trigger if exists notify_title_award on public.user_titles;
create trigger notify_title_award after insert on public.user_titles for each row execute function public.notify_title_award();
