-- Avoid duplicate permissive SELECT policies for authenticated map-report readers.
drop policy if exists "map reports public verified read" on public.map_reports;
drop policy if exists "map reports editor read" on public.map_reports;

create policy "map reports public verified read"
on public.map_reports
for select
to anon
using (status = 'verified' and expires_at > now());

create policy "map reports authenticated read"
on public.map_reports
for select
to authenticated
using (
  (status = 'verified' and expires_at > now())
  or private.can_edit_content()
);
