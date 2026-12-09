-- Only source-verified, non-demo destinations may be read by public visitors.
-- Editors retain access to drafts and records under review.
drop policy if exists "destinations public published read" on public.destinations;

create policy "destinations public verified read"
on public.destinations
for select
to anon
using (
  status = 'published'
  and is_demo = false
  and verification_status = 'verified'
);

create policy "destinations authenticated read"
on public.destinations
for select
to authenticated
using (
  (
    status = 'published'
    and is_demo = false
    and verification_status = 'verified'
  )
  or private.can_edit_content()
);
