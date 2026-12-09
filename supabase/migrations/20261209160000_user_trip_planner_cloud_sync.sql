begin;

create table if not exists public.user_trip_planner_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object'),
  updated_at timestamptz not null default now(),
  constraint user_trip_planner_state_size check (pg_column_size(state) <= 262144)
);

alter table public.user_trip_planner_state enable row level security;

drop policy if exists "trip planner owner access" on public.user_trip_planner_state;
create policy "trip planner owner access"
  on public.user_trip_planner_state
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_trip_planner_state to authenticated;

commit;
