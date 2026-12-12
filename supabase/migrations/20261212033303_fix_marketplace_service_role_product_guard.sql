-- Allow trusted service-role maintenance while enforcing seller moderation for user sessions.
create or replace function private.enforce_seller_product_review()
returns trigger language plpgsql security definer
set search_path = public, private, pg_temp
as $$
begin
  if auth.uid() is not null and not private.can_edit_content() then
    if new.seller_store_id is null or not private.is_store_owner(new.seller_store_id) then
      raise exception 'فقط فروشنده تأییدشده می‌تواند محصول فروشگاه خودش را مدیریت کند.';
    end if;
    if tg_op = 'UPDATE' and old.seller_store_id is distinct from new.seller_store_id then
      raise exception 'انتقال محصول بین فروشگاه‌ها مجاز نیست.';
    end if;
    new.status := 'draft';
    new.review_status := 'pending';
    new.published_at := null;
  end if;
  return new;
end;
$$;