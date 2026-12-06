-- Admin-only activity feed. Events are recorded from new progress going forward.
create table if not exists public.activity_events (
  id bigint generated always as identity primary key,
  event_type text not null check (event_type in ('completion', 'verification', 'achievement', 'map_pack')),
  actor_username text not null default 'Player',
  details text not null,
  target_id text,
  created_at timestamptz not null default now()
);
create index if not exists activity_events_created_at_idx on public.activity_events (created_at desc);
create unique index if not exists activity_events_map_pack_once_idx
  on public.activity_events (event_type, actor_username, target_id)
  where event_type = 'map_pack' and target_id is not null;

alter table public.activity_events enable row level security;
drop policy if exists "Admins can read activity events" on public.activity_events;
create policy "Admins can read activity events"
  on public.activity_events for select to authenticated using (public.is_admin());
grant select on public.activity_events to authenticated;

create or replace function public.capture_list_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  old_records jsonb := '[]'::jsonb;
  old_verifier text := '';
  current_verifier text;
  record_item jsonb;
  player_name text;
  pack record;
  pack_complete boolean;
  list_name text;
begin
  list_name := case when tg_table_name = 'levels' then 'Main List' else 'Challenge List' end;
  if tg_op = 'UPDATE' then
    old_records := case when jsonb_typeof(old.records) = 'array' then old.records else '[]'::jsonb end;
    old_verifier := lower(coalesce(old.verifier, ''));
  end if;

  current_verifier := lower(trim(coalesce(new.verifier, '')));
  if current_verifier <> '' and current_verifier <> old_verifier then
    insert into public.activity_events(event_type, actor_username, details, target_id)
    values ('verification', trim(new.verifier), 'verified "' || new.name || '" on the ' || list_name || '.', tg_table_name || ':' || new.id::text);
  end if;

  for record_item in
    select value from jsonb_array_elements(case when jsonb_typeof(new.records) = 'array' then new.records else '[]'::jsonb end)
  loop
    if not (old_records @> jsonb_build_array(record_item))
       and coalesce(nullif(record_item->>'percent', '')::numeric, 0) >= 100 then
      player_name := trim(coalesce(record_item->>'user', 'Player'));
      insert into public.activity_events(event_type, actor_username, details, target_id)
      values ('completion', player_name, 'completed "' || new.name || '" on the ' || list_name || '.', tg_table_name || ':' || new.id::text || ':' || md5(record_item::text));

      for pack in
        select * from public.map_packs
        where list_type = case when tg_table_name = 'levels' then 'main' else 'challenge' end
          and new.id = any(level_ids)
      loop
        if pack.list_type = 'main' then
          select not exists (
            select 1 from unnest(pack.level_ids) required(level_id)
            where not exists (
              select 1 from public.levels l
              cross join lateral jsonb_array_elements(case when jsonb_typeof(l.records) = 'array' then l.records else '[]'::jsonb end) r
              where l.id = required.level_id
                and lower(coalesce(r->>'user', '')) = lower(player_name)
                and coalesce(nullif(r->>'percent', '')::numeric, 0) >= 100
            )
          ) into pack_complete;
        else
          select not exists (
            select 1 from unnest(pack.level_ids) required(level_id)
            where not exists (
              select 1 from public.challenge_levels l
              cross join lateral jsonb_array_elements(case when jsonb_typeof(l.records) = 'array' then l.records else '[]'::jsonb end) r
              where l.id = required.level_id
                and lower(coalesce(r->>'user', '')) = lower(player_name)
                and coalesce(nullif(r->>'percent', '')::numeric, 0) >= 100
            )
          ) into pack_complete;
        end if;

        if pack_complete then
          insert into public.activity_events(event_type, actor_username, details, target_id)
          values ('map_pack', lower(player_name), 'completed the "' || pack.name || '" Map Pack.', pack.id::text)
          on conflict (event_type, actor_username, target_id)
            where event_type = 'map_pack' and target_id is not null do nothing;
        end if;
      end loop;
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists capture_main_list_activity on public.levels;
create trigger capture_main_list_activity after insert or update of records, verifier on public.levels
for each row execute function public.capture_list_activity();
drop trigger if exists capture_challenge_list_activity on public.challenge_levels;
create trigger capture_challenge_list_activity after insert or update of records, verifier on public.challenge_levels
for each row execute function public.capture_list_activity();

create or replace function public.capture_achievement_activity()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  player_name text;
  achievement_name text;
begin
  select username into player_name from public.profiles where id = new.user_id;
  select name into achievement_name from public.achievements where id = new.achievement_id;
  insert into public.activity_events(event_type, actor_username, details, target_id)
  values ('achievement', coalesce(player_name, 'Player'),
    'unlocked the "' || coalesce(achievement_name, 'Achievement') || '" achievement.',
    new.achievement_id::text);
  return new;
end;
$$;
drop trigger if exists capture_achievement_activity on public.user_achievements;
create trigger capture_achievement_activity after insert on public.user_achievements
for each row execute function public.capture_achievement_activity();
