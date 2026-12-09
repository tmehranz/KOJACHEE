begin;

create table if not exists public.user_map_trips (
  user_id uuid not null references auth.users(id) on delete cascade,
  trip_key text not null check (length(btrim(trip_key)) between 1 and 120),
  title text not null check (length(btrim(title)) between 1 and 160),
  trip_snapshot jsonb not null check (jsonb_typeof(trip_snapshot) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, trip_key)
);

create index if not exists user_map_trips_updated_idx
  on public.user_map_trips (user_id, updated_at desc);

alter table public.user_map_trips enable row level security;

drop policy if exists "map trips owner access" on public.user_map_trips;
create policy "map trips owner access"
  on public.user_map_trips
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_map_trips to authenticated;

commit;
