begin;

create table if not exists public.user_map_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  place_key text not null check (length(btrim(place_key)) between 1 and 200),
  place_snapshot jsonb not null check (jsonb_typeof(place_snapshot) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, place_key)
);

create index if not exists user_map_favorites_updated_idx
  on public.user_map_favorites (user_id, updated_at desc);

alter table public.user_map_favorites enable row level security;

drop policy if exists "map favorites owner access" on public.user_map_favorites;
create policy "map favorites owner access"
  on public.user_map_favorites
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_map_favorites to authenticated;

commit;
