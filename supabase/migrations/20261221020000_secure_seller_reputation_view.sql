-- Keep the aggregate view outside the exposed API schema.
-- A narrowly scoped RPC exposes only the authenticated seller's aggregate row.
alter view public.seller_reputation_summary set schema private;
revoke all on private.seller_reputation_summary from public, anon, authenticated;

create or replace function public.get_my_seller_reputation()
returns table (
  paid_items bigint,
  delivered_items bigint,
  rejected_or_cancelled_items bigint,
  fulfillment_rate_pct numeric,
  cancellation_rate_pct numeric,
  verified_review_count bigint,
  verified_average_rating numeric,
  question_count bigint,
  answered_question_count bigint,
  response_rate_pct numeric,
  average_response_hours numeric,
  reputation_score numeric,
  reputation_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_store_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select s.id into v_store_id
  from public.seller_stores s
  where s.owner_user_id = auth.uid()
    and s.status = 'approved'
  limit 1;

  if v_store_id is null then
    raise exception 'Approved seller store required';
  end if;

  return query
  select
    v.paid_items,
    v.delivered_items,
    v.rejected_or_cancelled_items,
    v.fulfillment_rate_pct,
    v.cancellation_rate_pct,
    v.verified_review_count,
    v.verified_average_rating,
    v.question_count,
    v.answered_question_count,
    v.response_rate_pct,
    v.average_response_hours,
    v.reputation_score,
    v.reputation_status
  from private.seller_reputation_summary v
  where v.seller_store_id = v_store_id;
end;
$function$;

revoke all on function public.get_my_seller_reputation() from public, anon;
grant execute on function public.get_my_seller_reputation() to authenticated;
comment on function public.get_my_seller_reputation() is
  'Returns only the calling approved seller owner’s aggregate reputation metrics; no customer or order identifiers are exposed.';
