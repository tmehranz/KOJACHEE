-- Seller reputation metrics: aggregates only, never expose customer/order PII.
create or replace view public.seller_reputation_summary
with (security_barrier = true)
as
with order_metrics as (
  select
    ss.id as seller_store_id,
    count(oi.id) filter (where o.payment_status = 'paid')::bigint as paid_items,
    count(oi.id) filter (
      where o.payment_status = 'paid'
        and o.status = 'delivered'
        and oi.seller_status = 'delivered'
    )::bigint as delivered_items,
    count(oi.id) filter (
      where o.payment_status = 'paid'
        and (oi.seller_status in ('rejected', 'cancelled') or o.status = 'cancelled')
    )::bigint as rejected_or_cancelled_items
  from public.seller_stores ss
  left join public.order_items oi on oi.seller_store_id = ss.id
  left join public.orders o on o.id = oi.order_id
  group by ss.id
),
review_metrics as (
  select
    p.seller_store_id,
    count(pr.id)::bigint as verified_review_count,
    avg(pr.rating)::numeric(4,2) as verified_average_rating
  from public.products p
  left join public.product_reviews pr
    on pr.product_id = p.id
   and pr.status = 'approved'
   and pr.verified_purchase = true
  group by p.seller_store_id
),
question_metrics as (
  select
    p.seller_store_id,
    count(pq.id)::bigint as question_count,
    count(pq.id) filter (
      where pq.answer is not null and length(btrim(pq.answer)) > 0
    )::bigint as answered_question_count,
    avg(extract(epoch from (pq.answered_at - pq.created_at)) / 3600.0)
      filter (where pq.answered_at is not null and pq.answered_at >= pq.created_at) as average_response_hours
  from public.products p
  left join public.product_questions pq on pq.product_id = p.id
  group by p.seller_store_id
),
combined as (
  select
    ss.id as seller_store_id,
    ss.status as seller_status,
    coalesce(om.paid_items, 0) as paid_items,
    coalesce(om.delivered_items, 0) as delivered_items,
    coalesce(om.rejected_or_cancelled_items, 0) as rejected_or_cancelled_items,
    case when coalesce(om.paid_items, 0) > 0
      then round(100.0 * om.delivered_items / om.paid_items, 1) end as fulfillment_rate_pct,
    case when coalesce(om.paid_items, 0) > 0
      then round(100.0 * om.rejected_or_cancelled_items / om.paid_items, 1) end as cancellation_rate_pct,
    coalesce(rm.verified_review_count, 0) as verified_review_count,
    rm.verified_average_rating,
    coalesce(qm.question_count, 0) as question_count,
    coalesce(qm.answered_question_count, 0) as answered_question_count,
    case when coalesce(qm.question_count, 0) > 0
      then round(100.0 * qm.answered_question_count / qm.question_count, 1) end as response_rate_pct,
    qm.average_response_hours
  from public.seller_stores ss
  left join order_metrics om on om.seller_store_id = ss.id
  left join review_metrics rm on rm.seller_store_id = ss.id
  left join question_metrics qm on qm.seller_store_id = ss.id
)
select
  seller_store_id,
  seller_status,
  paid_items,
  delivered_items,
  rejected_or_cancelled_items,
  fulfillment_rate_pct,
  cancellation_rate_pct,
  verified_review_count,
  verified_average_rating,
  question_count,
  answered_question_count,
  response_rate_pct,
  case when average_response_hours is not null
    then round(average_response_hours::numeric, 1) end as average_response_hours,
  case
    when paid_items < 5 then null
    else round((
      (coalesce(fulfillment_rate_pct, 0) * 40.0)
      + ((100.0 - coalesce(cancellation_rate_pct, 0)) * 20.0)
      + (coalesce(verified_average_rating, 0) * 20.0 * 25.0 * case when verified_review_count > 0 then 1 else 0 end)
      + (coalesce(response_rate_pct, 0) * 15.0 * case when question_count > 0 then 1 else 0 end)
    ) / (
      60.0
      + case when verified_review_count > 0 then 25.0 else 0.0 end
      + case when question_count > 0 then 15.0 else 0.0 end
    ) * 100.0, 1)
  end as reputation_score,
  case
    when paid_items < 5 then 'insufficient_data'
    else 'rated'
  end as reputation_status
from combined;

comment on view public.seller_reputation_summary is
  'Privacy-safe seller reputation aggregates. A public score is withheld until at least five paid seller order items exist; only approved verified-purchase reviews contribute to rating.';

revoke all on public.seller_reputation_summary from public;
grant select on public.seller_reputation_summary to anon, authenticated;
