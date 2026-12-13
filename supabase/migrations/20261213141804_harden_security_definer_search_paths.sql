-- Keep exposed authenticated RPCs on an empty search_path.
-- Each function already schema-qualifies application relations and helpers;
-- PostgreSQL built-ins remain available through pg_catalog.
alter function public.admin_create_seller_settlement(uuid) set search_path = '';
alter function public.admin_mark_seller_settlement_paid(uuid,text,text) set search_path = '';
alter function public.admin_set_marketplace_commission(integer) set search_path = '';
alter function public.admin_update_return_request(uuid,text,text,text) set search_path = '';
alter function public.answer_product_question(uuid,text) set search_path = '';
alter function public.create_cod_order_with_coupon(jsonb,jsonb,text,text) set search_path = '';
alter function public.create_cod_order_with_coupon(jsonb,jsonb,text,text,uuid) set search_path = '';
alter function public.get_procurement_alerts() set search_path = '';
alter function public.get_purchase_order_timeline(uuid) set search_path = '';
alter function public.get_seller_dashboard_summary() set search_path = '';
alter function public.get_seller_orders() set search_path = '';
alter function public.get_supplier_product_price_history(uuid) set search_path = '';
alter function public.request_order_item_return(uuid,text,text) set search_path = '';
alter function public.seller_update_return_request(uuid,text,text) set search_path = '';
alter function public.update_seller_order_item(uuid,text,text,text) set search_path = '';
