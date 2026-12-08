-- Cache stable auth.uid() lookups once per statement instead of per row.
alter policy "customer self or admin read" on public.customers
  using ((profile_id = (select auth.uid())) or private.is_admin());
alter policy "favorite owner or admin access" on public.favorites
  using ((user_id = (select auth.uid())) or private.is_admin())
  with check ((user_id = (select auth.uid())) or private.is_admin());
alter policy "order items owner or authorized staff read" on public.order_items
  using (exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and ((o.user_id = (select auth.uid())) or private.can_manage_orders() or private.can_manage_finance())
  ));
alter policy "order owner or authorized staff read" on public.orders
  using ((user_id = (select auth.uid())) or private.can_manage_orders() or private.can_manage_finance());
alter policy "profile self or admin read" on public.profiles
  using ((id = (select auth.uid())) or private.is_admin());
alter policy "profile self update" on public.profiles
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
alter policy "trip stop owner or admin access" on public.trip_stops
  using (exists (
    select 1 from public.trips t
    where t.id = trip_stops.trip_id
      and ((t.user_id = (select auth.uid())) or private.is_admin())
  ))
  with check (exists (
    select 1 from public.trips t
    where t.id = trip_stops.trip_id
      and ((t.user_id = (select auth.uid())) or private.is_admin())
  ));
alter policy "trip owner or admin access" on public.trips
  using ((user_id = (select auth.uid())) or private.is_admin())
  with check ((user_id = (select auth.uid())) or private.is_admin());
