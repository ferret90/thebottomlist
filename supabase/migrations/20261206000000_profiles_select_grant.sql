-- Allow the browser's public Supabase client to read public profile fields.
-- Row-level security still controls which rows are visible.
grant select on table public.profiles to anon, authenticated;
