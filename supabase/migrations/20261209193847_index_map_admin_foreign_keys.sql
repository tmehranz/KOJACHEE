-- Add covering indexes for map administration foreign keys flagged by Supabase Performance Advisor.
-- These indexes improve joins and parent-row updates/deletes as map data grows.
create index if not exists map_places_created_by_idx on public.map_places (created_by);
create index if not exists map_places_updated_by_idx on public.map_places (updated_by);
create index if not exists map_reports_created_by_idx on public.map_reports (created_by);
create index if not exists map_reports_reviewed_by_idx on public.map_reports (reviewed_by);
create index if not exists map_settings_updated_by_idx on public.map_settings (updated_by);
