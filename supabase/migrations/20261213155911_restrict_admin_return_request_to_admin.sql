-- Return-request state changes are exposed only through the admin console,
-- whose authenticated gate requires the admin role.
create or replace function public.admin_update_return_request(
  p_request_id uuid,
  p_status text,
  p_refund_reference text default null,
  p_note text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare v_request public.order_item_return_requests%rowtype;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Not authorized'; end if;
 select * into v_request from public.order_item_return_requests where id=p_request_id for update;
 if not found then raise exception 'Return request not found'; end if;
 if not (
   (v_request.status='requested' and p_status in ('approved','rejected')) or
   (v_request.status='approved' and p_status='received') or
   (v_request.status='received' and p_status='refund_recorded') or
   (v_request.status in ('rejected','refund_recorded') and p_status='closed')
 ) then raise exception 'Invalid return status transition'; end if;
 if p_status='refund_recorded' and length(trim(coalesce(p_refund_reference,'')))<3 then raise exception 'Refund reference is required'; end if;
 update public.order_item_return_requests set status=p_status,
   refund_reference=case when p_status='refund_recorded' then trim(p_refund_reference) else refund_reference end,
   admin_note=left(trim(coalesce(p_note,'')),1000),updated_at=now(),updated_by=auth.uid(),
   resolved_at=case when p_status in ('rejected','received','refund_recorded','closed') then now() else null end
 where id=p_request_id;
 return true;
end;
$function$;
