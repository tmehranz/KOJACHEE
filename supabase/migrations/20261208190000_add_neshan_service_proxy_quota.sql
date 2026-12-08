create table if not exists public.map_api_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, window_start)
);

create index if not exists map_api_usage_window_idx
  on public.map_api_usage (window_start);

alter table public.map_api_usage enable row level security;
revoke all on table public.map_api_usage from public, anon, authenticated;
grant all on table public.map_api_usage to service_role;

create or replace function public.consume_map_neshan_quota(
  p_user_id uuid,
  p_limit integer default 50
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_window timestamptz := date_trunc('minute', now());
begin
  if p_user_id is null or p_limit < 1 or p_limit > 120 then
    raise exception 'Invalid quota arguments';
  end if;

  insert into public.map_api_usage (user_id, window_start, request_count, updated_at)
  values (p_user_id, v_window, 1, now())
  on conflict (user_id, window_start)
  do update set
    request_count = public.map_api_usage.request_count + 1,
    updated_at = now()
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_map_neshan_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_map_neshan_quota(uuid, integer) to service_role;
