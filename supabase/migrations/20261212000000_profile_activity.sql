-- Include approval timestamps in public record entries so profile activity can be ordered.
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
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if decision not in ('approved', 'rejected') then raise exception 'Invalid review decision'; end if;

  select * into item
  from public.record_submissions
  where id = submission_id and status = 'pending'
  for update;
  if not found then raise exception 'Submission not found or already reviewed'; end if;

  if decision = 'approved' then
    select username into player_name from public.profiles where id = item.user_id;
    update public.levels
    set records = records || jsonb_build_array(jsonb_build_object(
      'user', coalesce(player_name, 'Player'),
      'link', item.proof_url,
      'percent', item.percent,
      'hz', item.refresh_rate,
      'created_at', now()
    )),
    updated_at = now()
    where id = item.level_id;
    if not found then raise exception 'The submitted level no longer exists'; end if;
  end if;

  update public.record_submissions set status = decision where id = submission_id;
end;
$$;
revoke all on function public.review_record_submission(uuid, text) from public;
grant execute on function public.review_record_submission(uuid, text) to authenticated;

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
      'hz', item.refresh_rate,
      'created_at', now()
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
