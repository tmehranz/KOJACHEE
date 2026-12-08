-- Community map updates: moderated, expiring reports.
create table if not exists public.map_reports (
  id uuid primary key default gen_random_uuid(),
  report_type text not null check (report_type in ('traffic','accident','police','speed_camera','speed_bump','road_closure','hazard','map_error','missing_place')),
  title text not null,
  description text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  place_name text,
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  source text not null default 'community' check (source in ('community','admin')),
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  expires_at timestamptz not null default (now() + interval '6 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists map_reports_public_active_idx on public.map_reports (status, expires_at);
create index if not exists map_reports_location_idx on public.map_reports (latitude, longitude);
alter table public.map_reports enable row level security;
drop policy if exists "map reports public submit" on public.map_reports;
create policy "map reports public submit" on public.map_reports for insert to anon, authenticated
  with check (status = 'pending' and source = 'community' and created_by is null);
drop policy if exists "map reports public verified read" on public.map_reports;
create policy "map reports public verified read" on public.map_reports for select to anon, authenticated
  using (status = 'verified' and expires_at > now());
drop policy if exists "map reports editor read" on public.map_reports;
create policy "map reports editor read" on public.map_reports for select to authenticated
  using (private.can_edit_content());
drop policy if exists "map reports editor update" on public.map_reports;
create policy "map reports editor update" on public.map_reports for update to authenticated
  using (private.can_edit_content()) with check (private.can_edit_content());
drop policy if exists "map reports editor delete" on public.map_reports;
create policy "map reports editor delete" on public.map_reports for delete to authenticated
  using (private.can_edit_content());
grant select, insert on public.map_reports to anon, authenticated;
grant update, delete on public.map_reports to authenticated;
