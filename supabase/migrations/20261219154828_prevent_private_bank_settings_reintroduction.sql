-- Ensure the private bank singleton exists and block legacy clients from restoring
-- its private records to the publicly readable site_settings JSON document.
insert into public.admin_data_bank (id, categories, entries)
values ('global', '[]'::jsonb, '[]'::jsonb)
on conflict (id) do nothing;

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
