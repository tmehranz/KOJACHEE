-- P0 security fix: move private supplier/idea contact records out of publicly readable site settings.
create table if not exists public.admin_data_bank (
  id text primary key default 'global' check (id = 'global'),
  categories jsonb not null default '[]'::jsonb check (jsonb_typeof(categories) = 'array'),
  entries jsonb not null default '[]'::jsonb check (jsonb_typeof(entries) = 'array'),
  updated_at timestamptz not null default now()
);

alter table public.admin_data_bank enable row level security;
revoke all on public.admin_data_bank from public, anon, authenticated;
grant select, insert, update, delete on public.admin_data_bank to authenticated;

drop policy if exists admin_data_bank_admin_only on public.admin_data_bank;
create policy admin_data_bank_admin_only
  on public.admin_data_bank for all
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

-- Preserve any existing bank records before removing them from the public JSON document.
insert into public.admin_data_bank (id, categories, entries)
select
  'global',
  case when jsonb_typeof(settings->'dataBankCategories') = 'array' then settings->'dataBankCategories' else '[]'::jsonb end,
  case when jsonb_typeof(settings->'dataBankEntries') = 'array' then settings->'dataBankEntries' else '[]'::jsonb end
from public.site_settings
where id = 'global'
  and (settings ? 'dataBankCategories' or settings ? 'dataBankEntries')
on conflict (id) do nothing;

-- Ensure the singleton row exists even when no legacy bank data was present.
insert into public.admin_data_bank (id, categories, entries)
values ('global', '[]'::jsonb, '[]'::jsonb)
on conflict (id) do nothing;

update public.site_settings
set settings = settings - 'dataBankCategories' - 'dataBankEntries',
    updated_at = now()
where id = 'global'
  and (settings ? 'dataBankCategories' or settings ? 'dataBankEntries');

-- Defense in depth: older deployed clients must not reintroduce private fields.
create or replace function private.strip_private_admin_settings()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.settings := coalesce(new.settings, '{}'::jsonb) - 'dataBankCategories' - 'dataBankEntries';
  return new;
end;
$function$;
revoke all on function private.strip_private_admin_settings() from public, anon, authenticated;
drop trigger if exists strip_private_admin_settings on public.site_settings;
create trigger strip_private_admin_settings
before insert or update of settings on public.site_settings
for each row execute function private.strip_private_admin_settings();

comment on table public.admin_data_bank is
  'Private administrator-only storage for supplier contacts, internal notes, and idea bank records. Never expose through public site settings.';
