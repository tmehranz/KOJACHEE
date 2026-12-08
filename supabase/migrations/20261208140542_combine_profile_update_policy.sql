drop policy "profile admin update" on public.profiles;
drop policy "profile self update" on public.profiles;
create policy "profile self or admin update" on public.profiles
  for update to authenticated
  using ((id = (select auth.uid())) or private.is_admin())
  with check ((id = (select auth.uid())) or private.is_admin());
