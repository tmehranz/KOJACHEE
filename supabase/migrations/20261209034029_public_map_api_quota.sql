-- Allow public visitors to use ordinary map discovery without a full account.
-- The caller identifier is a keyed HMAC-SHA-256; raw network addresses are never stored.
create table if not exists public.public_map_api_usage (
  client_hash text not null check (client_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (client_hash, window_start)
);

create index if not exists public_map_api_usage_window_idx
  on public.public_map_api_usage (window_start);

alter table public.public_map_api_usage enable row level security;
revoke all on table public.public_map_api_usage from public, anon, authenticated;
grant all on table public.public_map_api_usage to service_role;

create or replace function public.consume_public_map_neshan_quota(
  p_client_hash text,
  p_limit integer default 20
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
  if p_client_hash is null or p_client_hash !~ '^[0-9a-f]{64}$' or p_limit < 1 or p_limit > 40 then
    raise exception 'Invalid public map quota arguments';
  end if;

  insert into public.public_map_api_usage (client_hash, window_start, request_count, updated_at)
  values (p_client_hash, v_window, 1, now())
  on conflict (client_hash, window_start)
  do update set
    request_count = public.public_map_api_usage.request_count + 1,
    updated_at = now()
  returning request_count into v_count;

  -- Bound table growth without relying on an optional scheduler extension.
  delete from public.public_map_api_usage
  where window_start < v_window - interval '2 hours';

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_public_map_neshan_quota(text, integer) from public, anon, authenticated;
grant execute on function public.consume_public_map_neshan_quota(text, integer) to service_role;
