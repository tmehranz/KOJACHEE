create table if not exists public.user_trip_planner_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  version bigint not null,
  state jsonb not null,
  created_at timestamptz not null default now(),
  constraint user_trip_planner_history_user_version_key unique (user_id, version)
);

create index if not exists idx_user_trip_planner_history_user_created
  on public.user_trip_planner_history (user_id, created_at desc);

alter table public.user_trip_planner_history enable row level security;

drop policy if exists "trip planner history owner read" on public.user_trip_planner_history;
create policy "trip planner history owner read"
  on public.user_trip_planner_history for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "trip planner history owner insert" on public.user_trip_planner_history;
create policy "trip planner history owner insert"
  on public.user_trip_planner_history for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "trip planner history owner delete" on public.user_trip_planner_history;
create policy "trip planner history owner delete"
  on public.user_trip_planner_history for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, delete on public.user_trip_planner_history to authenticated;

create or replace function public.save_user_trip_planner_state(
  p_state jsonb,
  p_expected_version bigint
)
returns table(saved boolean, current_version bigint, current_state jsonb)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_version bigint;
  v_state jsonb;
  v_new_version bigint;
  v_new_state jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_state is null or jsonb_typeof(p_state) <> 'object' then
    raise exception 'Planner state must be a JSON object' using errcode = '22023';
  end if;
  if pg_column_size(p_state) > 245760 then
    raise exception 'Planner state exceeds the allowed size' using errcode = '22023';
  end if;

  select planner.version, planner.state
    into v_version, v_state
    from public.user_trip_planner_state as planner
    where planner.user_id = v_user_id
    for update;

  if not found then
    if p_expected_version <> 0 then
      return query select false, 0::bigint, '{}'::jsonb;
      return;
    end if;

    insert into public.user_trip_planner_state (user_id, state, version, updated_at)
    values (v_user_id, p_state, 1, now())
    on conflict (user_id) do nothing
    returning version, state into v_new_version, v_new_state;

    if found then
      return query select true, v_new_version, v_new_state;
      return;
    end if;

    select planner.version, planner.state
      into v_version, v_state
      from public.user_trip_planner_state as planner
      where planner.user_id = v_user_id;
    return query select false, v_version, v_state;
    return;
  end if;

  if v_version <> p_expected_version then
    return query select false, v_version, v_state;
    return;
  end if;

  insert into public.user_trip_planner_history (user_id, version, state)
  values (v_user_id, v_version, v_state)
  on conflict (user_id, version) do nothing;

  update public.user_trip_planner_state
    set state = p_state,
        version = v_version + 1,
        updated_at = now()
    where user_id = v_user_id and version = v_version
    returning version, state into v_new_version, v_new_state;

  delete from public.user_trip_planner_history
    where user_id = v_user_id
      and version not in (
        select history.version
        from public.user_trip_planner_history as history
        where history.user_id = v_user_id
        order by history.version desc
        limit 20
      );

  return query select true, v_new_version, v_new_state;
end;
$$;

revoke all on function public.save_user_trip_planner_state(jsonb, bigint) from public, anon;
grant execute on function public.save_user_trip_planner_state(jsonb, bigint) to authenticated;
