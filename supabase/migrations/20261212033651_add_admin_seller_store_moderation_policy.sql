create policy "seller stores admin update" on public.seller_stores
for update to authenticated using (private.is_admin()) with check (private.is_admin());