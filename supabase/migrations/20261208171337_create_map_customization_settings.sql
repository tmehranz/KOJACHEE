-- Persistent no-code map appearance and behavior settings.
create table if not exists public.map_settings (
  id smallint primary key default 1 check (id = 1),
  config jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.map_settings enable row level security;
drop policy if exists "map settings public read" on public.map_settings;
create policy "map settings public read" on public.map_settings for select to anon, authenticated using (true);
drop policy if exists "map settings editor insert" on public.map_settings;
create policy "map settings editor insert" on public.map_settings for insert to authenticated with check (private.can_edit_content());
drop policy if exists "map settings editor update" on public.map_settings;
create policy "map settings editor update" on public.map_settings for update to authenticated using (private.can_edit_content()) with check (private.can_edit_content());
grant select on public.map_settings to anon, authenticated;
grant insert, update on public.map_settings to authenticated;
insert into public.map_settings (id, config)
values (1, '{"defaultStyle":"liberty","mapHeight":420,"panelWidth":340,"markerSize":34,"markerColor":"#214b3a","routeColor":"#d18b35","categories":[]}'::jsonb)
on conflict (id) do nothing;
