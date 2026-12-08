-- Restore the intended Data API grants for the storefront product catalog.
-- RLS policies continue to enforce published-only public reads and editor-only writes.
GRANT SELECT ON TABLE public.products TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.products TO authenticated;

-- Complete the three FK indexes missed by the generic migration check.
CREATE INDEX IF NOT EXISTS destination_media_media_id_idx
  ON public.destination_media (media_id);
CREATE INDEX IF NOT EXISTS favorites_destination_id_idx
  ON public.favorites (destination_id);
CREATE INDEX IF NOT EXISTS supplier_products_product_id_idx
  ON public.supplier_products (product_id);

-- These three are duplicates of pre-existing indexes and add write overhead.
DROP INDEX IF EXISTS public.idx_orders_user_id_fk;
DROP INDEX IF EXISTS public.idx_trip_stops_trip_id_fk;
DROP INDEX IF EXISTS public.idx_trips_user_id_fk;
