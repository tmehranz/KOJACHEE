-- Persistent, curated points of interest for the KOJACHEE travel map.
create table if not exists public.map_places (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 180),
  category text not null check (category in ('tourism','nature','camping','accommodation','fuel','repair','market','shop','restaurant','parking','health','emergency','services','viewpoint','water','transport','ferry','other')),
  province text,
  city text,
  address text,
  description text,
  latitude numeric(10,7) not null check (latitude between -90 and 90),
  longitude numeric(10,7) not null check (longitude between -180 and 180),
  phone text,
  website text,
  opening_hours text,
  travel_modes text[] not null default array['auto','pedestrian']::text[],
  tags text[] not null default '{}'::text[],
  access_notes text,
  safety_notes text,
  official_source_url text,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','submitted','verified','rejected')),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  is_demo boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists map_places_public_category_idx on public.map_places (category, province) where status='published' and is_demo=false;
create index if not exists map_places_coordinates_idx on public.map_places (latitude, longitude);
alter table public.map_places enable row level security;
drop policy if exists "map places public read" on public.map_places;
create policy "map places public read" on public.map_places for select to anon,authenticated using ((status='published' and is_demo=false) or private.can_edit_content());
drop policy if exists "map places editor insert" on public.map_places;
create policy "map places editor insert" on public.map_places for insert to authenticated with check (private.can_edit_content());
drop policy if exists "map places editor update" on public.map_places;
create policy "map places editor update" on public.map_places for update to authenticated using (private.can_edit_content()) with check (private.can_edit_content());
drop policy if exists "map places editor delete" on public.map_places;
create policy "map places editor delete" on public.map_places for delete to authenticated using (private.can_edit_content());
grant select on public.map_places to anon,authenticated;
grant insert,update,delete on public.map_places to authenticated;
