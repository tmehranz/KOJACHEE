-- Public map points must pass editorial/source verification before becoming visible.
drop policy if exists "map places public read" on public.map_places;
create policy "map places public read"
on public.map_places
for select
to anon, authenticated
using (
  (status = 'published' and is_demo = false and verification_status = 'verified')
  or private.can_edit_content()
);
