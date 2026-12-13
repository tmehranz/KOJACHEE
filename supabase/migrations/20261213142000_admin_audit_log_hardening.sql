create schema if not exists private;

create or replace function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $audit$
declare
  row_id text;
begin
  if tg_op = 'DELETE' then row_id := to_jsonb(old)->>'id';
  else row_id := to_jsonb(new)->>'id';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),lower(tg_op),tg_table_name,row_id,
    jsonb_build_object('source','database_trigger','table',tg_table_name));
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$audit$;

revoke all on function private.write_audit_log() from public, anon, authenticated;
revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;

drop trigger if exists audit_content_pages on public.content_pages;
create trigger audit_content_pages after insert or update or delete on public.content_pages for each row execute function private.write_audit_log();
drop trigger if exists audit_destinations on public.destinations;
create trigger audit_destinations after insert or update or delete on public.destinations for each row execute function private.write_audit_log();
drop trigger if exists audit_expenses on public.expenses;
create trigger audit_expenses after insert or update or delete on public.expenses for each row execute function private.write_audit_log();
drop trigger if exists audit_financial_transactions on public.financial_transactions;
create trigger audit_financial_transactions after insert or update or delete on public.financial_transactions for each row execute function private.write_audit_log();
drop trigger if exists audit_media_assets on public.media_assets;
create trigger audit_media_assets after insert or update or delete on public.media_assets for each row execute function private.write_audit_log();
drop trigger if exists audit_orders on public.orders;
create trigger audit_orders after insert or update or delete on public.orders for each row execute function private.write_audit_log();
drop trigger if exists audit_products on public.products;
create trigger audit_products after insert or update or delete on public.products for each row execute function private.write_audit_log();
drop trigger if exists audit_purchase_orders on public.purchase_orders;
create trigger audit_purchase_orders after insert or update or delete on public.purchase_orders for each row execute function private.write_audit_log();
drop trigger if exists audit_suppliers on public.suppliers;
create trigger audit_suppliers after insert or update or delete on public.suppliers for each row execute function private.write_audit_log();

drop function if exists public.write_audit_log();
