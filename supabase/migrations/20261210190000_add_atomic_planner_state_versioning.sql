alter table public.user_trip_planner_state
  add column if not exists version bigint not null default 1;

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

  insert into public.user_trip_planner_state as existing (user_id, state, version, updated_at)
  values (v_user_id, p_state, 1, now())
  on conflict (user_id) do update
    set state = excluded.state,
        version = existing.version + 1,
        updated_at = now()
    where existing.version = p_expected_version
  returning existing.version, existing.state into v_version, v_state;

  if found then
    return query select true, v_version, v_state;
    return;
  end if;

  select row_state.version, row_state.state
    into v_version, v_state
    from public.user_trip_planner_state as row_state
    where row_state.user_id = v_user_id;

  return query select false, v_version, v_state;
end;
$$;

revoke all on function public.save_user_trip_planner_state(jsonb, bigint) from public, anon;
grant execute on function public.save_user_trip_planner_state(jsonb, bigint) to authenticated;
