alter table public.destinations
  drop constraint if exists destinations_coordinates_pair_check;

alter table public.destinations
  add constraint destinations_coordinates_pair_check
  check (
    (latitude is null) = (longitude is null)
    and (
      latitude is null
      or (
        latitude between -90 and 90
        and longitude between -180 and 180
      )
    )
  );
