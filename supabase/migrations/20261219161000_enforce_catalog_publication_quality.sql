-- Enforce publication quality at the database boundary, not only in admin UI.
-- Existing demo products remain displayable and non-purchasable without photos.
alter table public.products
  add constraint products_publication_requires_approved_image
  check (
    is_demo
    or status <> 'published'
    or (review_status = 'approved' and cardinality(gallery_urls) > 0)
  ) not valid;
alter table public.products
  validate constraint products_publication_requires_approved_image;

-- Public destinations must have a complete, verified visitor-information record.
alter table public.destinations
  add constraint destinations_publication_requires_complete_verified_record
  check (
    status <> 'published'
    or (
      is_demo = false
      and verification_status = 'verified'
      and official_source_url is not null
      and official_source_url ~ '^https?://'
      and latitude is not null
      and longitude is not null
      and cover_image_url is not null
      and cover_image_url ~ '^https?://'
      and cardinality(best_seasons) > 0
      and visit_duration_minutes is not null
      and access_notes is not null
      and length(trim(access_notes)) > 0
      and safety_notes is not null
      and length(trim(safety_notes)) > 0
    )
  ) not valid;
alter table public.destinations
  validate constraint destinations_publication_requires_complete_verified_record;

-- A supplier cannot be marked verified without a traceable source and a separately verified contact.
alter table public.suppliers
  add constraint suppliers_verified_requires_verified_contact
  check (
    verification_status <> 'verified'
    or (
      contact_verification_status = 'verified'
      and source_url is not null
      and source_url ~ '^https?://'
      and (phone is not null or email is not null or website is not null)
      and last_verified_at is not null
    )
  ) not valid;
alter table public.suppliers
  validate constraint suppliers_verified_requires_verified_contact;
