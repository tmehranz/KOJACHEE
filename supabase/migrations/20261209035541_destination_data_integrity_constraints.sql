alter table public.destinations
  add constraint destinations_verified_source_required
  check (
    verification_status <> 'verified'
    or (
      official_source_url is not null
      and official_source_url ~* '^https?://'
      and source_verified_at is not null
    )
  ),
  add constraint destinations_publication_requires_verification
  check (
    is_demo = true
    or status <> 'published'
    or verification_status = 'verified'
  ),
  add constraint destinations_coordinates_pair_check
  check (
    (latitude is null and longitude is null)
    or (
      latitude between -90 and 90
      and longitude between -180 and 180
    )
  ),
  add constraint destinations_visit_duration_positive
  check (
    visit_duration_minutes is null
    or visit_duration_minutes between 1 and 10080
  );
