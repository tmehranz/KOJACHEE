create schema if not exists private;

create table if not exists public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status text,
  to_status text not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);

create index if not exists order_status_history_order_changed_idx
  on public.order_status_history(order_id, changed_at desc);

alter table public.order_status_history enable row level security;

revoke all on public.order_status_history from public, anon, authenticated;

drop policy if exists order_status_history_read on public.order_status_history;
create policy order_status_history_read on public.order_status_history
  for select to authenticated
  using (
    public.can_manage_orders()
    or exists (
      select 1 from public.orders o
      where o.id = order_status_history.order_id
        and o.user_id = (select auth.uid())
    )
  );

grant select on public.order_status_history to authenticated;

create or replace function private.record_order_status_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $history$
begin
  if auth.uid() is null and coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'Authenticated actor required for order status audit';
  end if;
  if tg_op = 'INSERT' then
    insert into public.order_status_history(order_id,from_status,to_status,changed_by)
    values(new.id,null,new.status,auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.order_status_history(order_id,from_status,to_status,changed_by)
    values(new.id,old.status,new.status,auth.uid());
  end if;
  return new;
end;
$history$;

revoke all on function private.record_order_status_history() from public, anon, authenticated;

drop trigger if exists record_order_status_history_insert on public.orders;
create trigger record_order_status_history_insert
  after insert on public.orders
  for each row execute function private.record_order_status_history();

drop trigger if exists record_order_status_history_update on public.orders;
create trigger record_order_status_history_update
  after update of status on public.orders
  for each row
  when (old.status is distinct from new.status)
  execute function private.record_order_status_history();
