-- Demo/sample catalog records must never be exposed through public read policies,
-- even if a draft is accidentally marked as published.
DROP POLICY IF EXISTS "products public published read" ON public.products;
CREATE POLICY "products public published read"
ON public.products
FOR SELECT
TO public
USING (
  (status = 'published' AND is_demo = false)
  OR private.can_edit_content()
  OR private.can_manage_inventory()
  OR private.can_manage_orders()
  OR private.can_manage_finance()
);

DROP POLICY IF EXISTS "destinations public published read" ON public.destinations;
CREATE POLICY "destinations public published read"
ON public.destinations
FOR SELECT
TO public
USING (
  (status = 'published' AND is_demo = false)
  OR private.can_edit_content()
);

DROP POLICY IF EXISTS "destination media public read" ON public.destination_media;
CREATE POLICY "destination media public read"
ON public.destination_media
FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1
    FROM public.destinations d
    WHERE d.id = destination_media.destination_id
      AND d.status = 'published'
      AND d.is_demo = false
  )
  OR private.can_edit_content()
);

DROP POLICY IF EXISTS "media public read" ON public.media_assets;
CREATE POLICY "media public read"
ON public.media_assets
FOR SELECT
TO public
USING (
  private.can_edit_content()
  OR EXISTS (
    SELECT 1
    FROM public.destination_media dm
    JOIN public.destinations d ON d.id = dm.destination_id
    WHERE dm.media_id = media_assets.id
      AND d.status = 'published'
      AND d.is_demo = false
  )
);
