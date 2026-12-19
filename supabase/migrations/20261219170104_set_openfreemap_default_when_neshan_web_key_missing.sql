update public.map_settings
set config = jsonb_set(coalesce(config, '{}'::jsonb), '{mapProvider}', '"openfreemap"'::jsonb, true)
where id = 1
  and config->>'mapProvider' = 'neshan'
  and coalesce(nullif(trim(config->>'neshanWebKey'), ''), '') = '';
