-- One-time SQL snippet to run in the Supabase SQL Editor (Dashboard -> SQL Editor)
-- Replace <PROJECT_REF> and <RANDOM_LONG_SECRET> before running.
-- Also run: supabase secrets set JANITOR_SECRET=<RANDOM_LONG_SECRET>

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Store secrets in Supabase Vault (never commit real secrets to migrations)
select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'project_url');
select vault.create_secret('<RANDOM_LONG_SECRET>', 'janitor_secret');

-- Schedule storage-janitor every 15 minutes
select cron.schedule(
  'storage-janitor',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/storage-janitor',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-janitor-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'janitor_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Verify the cron job is registered:
select jobid, jobname, schedule, active from cron.job where jobname = 'storage-janitor';
