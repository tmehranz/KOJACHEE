-- Centralized, authenticated client error reporting with strict ownership and rate limits.
create table public.client_error_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('error','unhandledrejection','network','performance')),
  message text not null check (char_length(message) between 1 and 1200),
  source text not null default '' check (char_length(source) <= 400),
  line integer not null default 0 check (line >= 0),
  column_number integer not null default 0 check (column_number >= 0),
  route text not null default '' check (char_length(route) <= 300),
  user_agent text not null default '' check (char_length(user_agent) <= 240),
  created_at timestamptz not null default now()
);
create index client_error_reports_created_at_idx on public.client_error_reports(created_at desc);
create index client_error_reports_user_created_idx on public.client_error_reports(user_id, created_at desc);
alter table public.client_error_reports enable row level security;
revoke all on public.client_error_reports from public, anon, authenticated;
grant insert, select on public.client_error_reports to authenticated;
grant usage, select on sequence public.client_error_reports_id_seq to authenticated;
create policy "users submit own runtime reports" on public.client_error_reports
for insert to authenticated with check (user_id = (select auth.uid()));
create policy "admins read runtime reports" on public.client_error_reports
for select to authenticated using (private.is_admin());

create or replace function private.limit_client_error_reports()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  recent_count integer;
begin
  if current_user_id is null or new.user_id is distinct from current_user_id then
    raise exception 'Runtime reports require the signed-in user identity.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(current_user_id::text));
  select count(*) into recent_count
  from public.client_error_reports r
  where r.user_id = current_user_id
    and r.created_at > pg_catalog.now() - interval '10 minutes';
  if recent_count >= 30 then
    raise exception 'Runtime report rate limit exceeded.';
  end if;
  return new;
end;
$$;
revoke all on function private.limit_client_error_reports() from public, anon, authenticated;
create trigger client_error_reports_rate_limit before insert on public.client_error_reports
for each row execute function private.limit_client_error_reports();
