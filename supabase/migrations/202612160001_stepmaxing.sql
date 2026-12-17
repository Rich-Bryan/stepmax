-- Run this migration in Supabase SQL Editor or with `supabase db push`.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Walker',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  steps integer not null default 0 check (steps >= 0),
  source text not null default 'health_provider' check (source in ('apple_health', 'health_connect', 'health_provider')),
  synced_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

alter table public.profiles enable row level security;
alter table public.game_state enable row level security;
alter table public.daily_activity enable row level security;

drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users manage own game state" on public.game_state;
create policy "Users manage own game state" on public.game_state for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "Users manage own daily activity" on public.daily_activity;
create policy "Users manage own daily activity" on public.daily_activity for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.game_state to authenticated;
grant select, insert, update, delete on public.daily_activity to authenticated;
