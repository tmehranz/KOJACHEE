-- Customer returns and complaint workflow (manual refund recording; no payment transfer).
create table if not exists public.order_item_return_requests (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references public.order_items(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  customer_id uuid not null references auth.users(id) on delete restrict,
  seller_store_id uuid references public.seller_stores(id) on delete restrict,
  reason text not null check (reason in ('damaged','wrong_item','not_as_described','missing_parts','changed_mind','other')),
  details text not null default '' check (char_length(details) <= 1500),
  status text not null default 'requested' check (status in ('requested','approved','rejected','received','refund_recorded','closed')),
  seller_note text,
  admin_note text,
  refund_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  updated_by uuid references auth.users(id),
  check (status <> 'refund_recorded' or (refund_reference is not null and length(trim(refund_reference)) >= 3))
);
create index if not exists order_item_return_requests_seller_idx on public.order_item_return_requests(seller_store_id,status,created_at desc);
create index if not exists order_item_return_requests_customer_idx on public.order_item_return_requests(customer_id,created_at desc);
alter table public.order_item_return_requests enable row level security;
drop policy if exists "return requests customer seller admin read" on public.order_item_return_requests;
create policy "return requests customer seller admin read" on public.order_item_return_requests for select to authenticated using (
 customer_id=auth.uid() or public.can_manage_orders() or exists(select 1 from public.seller_stores s where s.id=seller_store_id and s.owner_user_id=auth.uid())
);
grant select on public.order_item_return_requests to authenticated;
revoke insert,update,delete on public.order_item_return_requests from anon,authenticated;

create or replace function public.request_order_item_return(p_order_item_id uuid,p_reason text,p_details text default '')
returns uuid language plpgsql security definer set search_path=public,pg_temp
as $fn$
declare v_item public.order_items%rowtype; v_order public.orders%rowtype; v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_reason not in ('damaged','wrong_item','not_as_described','missing_parts','changed_mind','other') then raise exception 'Invalid return reason'; end if;
 if length(coalesce(p_details,''))>1500 then raise exception 'Details are too long'; end if;
 select * into v_item from public.order_items where id=p_order_item_id for update;
 if not found then raise exception 'Order item not found'; end if;
 select * into v_order from public.orders where id=v_item.order_id for update;
 if v_order.user_id is distinct from auth.uid() then raise exception 'Not authorized'; end if;
 if v_order.status<>'delivered' or v_item.seller_status<>'delivered' or v_order.payment_status<>'paid' then raise exception 'Only delivered and paid order items can be returned'; end if;
 insert into public.order_item_return_requests(order_item_id,order_id,customer_id,seller_store_id,reason,details)
 values(v_item.id,v_order.id,auth.uid(),v_item.seller_store_id,p_reason,left(trim(coalesce(p_details,'')),1500)) returning id into v_id;
 return v_id;
exception when unique_violation then raise exception 'A return request already exists for this order item';
end;
$fn$;

create or replace function public.seller_update_return_request(p_request_id uuid,p_status text,p_note text default null)
returns boolean language plpgsql security definer set search_path=public,pg_temp
as $fn$
declare v_request public.order_item_return_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 select * into v_request from public.order_item_return_requests where id=p_request_id for update;
 if not found then raise exception 'Return request not found'; end if;
 if not exists(select 1 from public.seller_stores s where s.id=v_request.seller_store_id and s.owner_user_id=auth.uid() and s.status='approved') then raise exception 'Not authorized'; end if;
 if p_status not in ('approved','rejected','received') then raise exception 'Invalid seller action'; end if;
 if (v_request.status='requested' and p_status not in ('approved','rejected')) or (v_request.status='approved' and p_status<>'received') then raise exception 'Invalid return status transition'; end if;
 update public.order_item_return_requests set status=p_status,seller_note=left(trim(coalesce(p_note,'')),1000),updated_at=now(),updated_by=auth.uid(),
   resolved_at=case when p_status in ('rejected','received') then now() else null end where id=p_request_id;
 return true;
end;
$fn$;

create or replace function public.admin_update_return_request(p_request_id uuid,p_status text,p_refund_reference text default null,p_note text default null)
returns boolean language plpgsql security definer set search_path=public,pg_temp
as $fn$
declare v_request public.order_item_return_requests%rowtype;
begin
 if auth.uid() is null or not public.can_manage_orders() then raise exception 'Not authorized'; end if;
 select * into v_request from public.order_item_return_requests where id=p_request_id for update;
 if not found then raise exception 'Return request not found'; end if;
 if p_status not in ('refund_recorded','closed') then raise exception 'Invalid admin action'; end if;
 if p_status='refund_recorded' and v_request.status<>'received' then raise exception 'Item must be received before refund is recorded'; end if;
 if p_status='refund_recorded' and length(trim(coalesce(p_refund_reference,'')))<3 then raise exception 'Refund reference is required'; end if;
 if p_status='closed' and v_request.status not in ('rejected','refund_recorded') then raise exception 'Only rejected or refunded requests can be closed'; end if;
 update public.order_item_return_requests set status=p_status,refund_reference=case when p_status='refund_recorded' then trim(p_refund_reference) else refund_reference end,
   admin_note=left(trim(coalesce(p_note,'')),1000),updated_at=now(),updated_by=auth.uid(),resolved_at=now() where id=p_request_id;
 return true;
end;
$fn$;
revoke all on function public.request_order_item_return(uuid,text,text) from public,anon;
revoke all on function public.seller_update_return_request(uuid,text,text) from public,anon;
revoke all on function public.admin_update_return_request(uuid,text,text,text) from public,anon;
grant execute on function public.request_order_item_return(uuid,text,text) to authenticated;
grant execute on function public.seller_update_return_request(uuid,text,text) to authenticated;
grant execute on function public.admin_update_return_request(uuid,text,text,text) to authenticated;
