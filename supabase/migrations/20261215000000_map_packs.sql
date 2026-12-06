-- Admin-managed map packs. Each pack belongs to exactly one list.
create table if not exists public.map_packs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  list_type text not null check (list_type in ('main', 'challenge')),
  level_ids bigint[] not null default '{}',
  bonus_points integer not null check (bonus_points between 1 and 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint map_packs_level_ids_nonempty check (cardinality(level_ids) > 0)
);

alter table public.map_packs enable row level security;

drop policy if exists "Map packs are publicly readable" on public.map_packs;
create policy "Map packs are publicly readable"
  on public.map_packs for select to anon, authenticated
  using (true);

drop policy if exists "Admins can manage map packs" on public.map_packs;
create policy "Admins can manage map packs"
  on public.map_packs for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.map_packs to anon, authenticated;
grant insert, update, delete on public.map_packs to authenticated;
