alter table public.map_places add column if not exists image_url text;

alter table public.map_places drop constraint if exists map_places_category_check;
alter table public.map_places add constraint map_places_category_check check (
  category in (
    'tourism','nature','camping','accommodation','fuel','repair','market','shop','restaurant','parking',
    'health','emergency','services','viewpoint','water','transport','ferry','atm','bank','toilet',
    'ev_charging','police','airport','railway','bus_stop','metro','taxi','post_office','car_wash',
    'car_rental','picnic_site','other','cafe','historical','hotel','park','entertainment','garden',
    'health_complex','shopping_mall','water_park','lodging','bus_station','metro_entrance','train_station',
    'helal_ahmar'
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'map-place-photos',
  'map-place-photos',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "map place photos public read" on storage.objects;
create policy "map place photos public read"
on storage.objects for select to anon, authenticated
using (bucket_id = 'map-place-photos');

drop policy if exists "map place photos editor upload" on storage.objects;
create policy "map place photos editor upload"
on storage.objects for insert to authenticated
with check (bucket_id = 'map-place-photos' and private.can_edit_content());

drop policy if exists "map place photos editor update" on storage.objects;
create policy "map place photos editor update"
on storage.objects for update to authenticated
using (bucket_id = 'map-place-photos' and private.can_edit_content())
with check (bucket_id = 'map-place-photos' and private.can_edit_content());

drop policy if exists "map place photos editor delete" on storage.objects;
create policy "map place photos editor delete"
on storage.objects for delete to authenticated
using (bucket_id = 'map-place-photos' and private.can_edit_content());
