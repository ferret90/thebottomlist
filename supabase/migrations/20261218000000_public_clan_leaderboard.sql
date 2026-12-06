-- Public clan leaderboard includes invite-only clans without exposing their rosters.
create or replace function public.get_clan_leaderboard()
returns table (
  clan_id uuid,
  clan_name text,
  clan_tag text,
  is_public boolean,
  member_count bigint,
  points bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with all_levels as (
    select 'main'::text as list_type, id, position, records, verifier
    from public.levels
    union all
    select 'challenge'::text as list_type, id, position, records, verifier
    from public.challenge_levels
  ),
  ranked_levels as (
    select
      list_type, id, records, verifier,
      case when count(*) over (partition by list_type) <= 1 then 500
        else round(500 - (490.0 * (row_number() over (partition by list_type order by position, id) - 1)
          / (count(*) over (partition by list_type) - 1)))::integer
      end as base_points
    from all_levels
  ),
  record_best as (
    select
      l.list_type,
      l.id as level_id,
      lower(btrim(r.item ->> 'user')) as username,
      max(least(100, greatest(0, coalesce(nullif(r.item ->> 'percent', '')::numeric, 0)))) as percent
    from ranked_levels l
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(l.records) = 'array' then l.records else '[]'::jsonb end
    ) as r(item)
    where nullif(btrim(r.item ->> 'user'), '') is not null
    group by l.list_type, l.id, lower(btrim(r.item ->> 'user'))
  ),
  record_points as (
    select round(l.base_points * rb.percent / 100)::bigint as points, rb.username
    from record_best rb
    join ranked_levels l on l.list_type = rb.list_type and l.id = rb.level_id
    where rb.percent > 0
  ),
  verifier_points as (
    select l.base_points::bigint as points, lower(btrim(l.verifier)) as username
    from ranked_levels l
    where nullif(btrim(l.verifier), '') is not null
  ),
  candidate_users as (
    select distinct username from record_best
  ),
  pack_points as (
    select mp.bonus_points::bigint as points, cu.username
    from candidate_users cu
    cross join public.map_packs mp
    where cardinality(mp.level_ids) > 0
      and not exists (
        select 1
        from unnest(mp.level_ids) as required(level_id)
        where not exists (
          select 1 from record_best rb
          where rb.list_type = mp.list_type
            and rb.level_id = required.level_id
            and rb.username = cu.username
            and rb.percent >= 100
        )
      )
  ),
  player_scores as (
    select username, sum(points)::bigint as points
    from (
      select username, points from record_points
      union all
      select username, points from verifier_points
      union all
      select username, points from pack_points
    ) score_rows
    group by username
  )
  select
    c.id,
    c.name,
    c.tag,
    c.is_public,
    count(cm.user_id)::bigint,
    coalesce(sum(ps.points), 0)::bigint
  from public.clans c
  left join public.clan_members cm on cm.clan_id = c.id
  left join public.profiles p on p.id = cm.user_id
  left join player_scores ps on ps.username = lower(p.username)
  group by c.id, c.name, c.tag, c.is_public
  order by coalesce(sum(ps.points), 0) desc, c.name asc;
$$;

revoke all on function public.get_clan_leaderboard() from public;
grant execute on function public.get_clan_leaderboard() to anon, authenticated;
