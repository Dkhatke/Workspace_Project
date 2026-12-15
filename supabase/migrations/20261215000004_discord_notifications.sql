-- Migration 4: Async Discord notification trigger on tasks

create or replace function public.notify_discord_on_task_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_enabled boolean;
  v_project_url text;
  v_secret text;
  v_event text;
  v_actor uuid;
  v_payload jsonb;
begin
  -- Fire only on INSERT, or when owner_id or status changed
  if tg_op = 'UPDATE' then
    if new.owner_id is not distinct from old.owner_id
       and new.status is not distinct from old.status then
      return null;
    end if;
  end if;

  select ws.discord_notifications_enabled
    into v_enabled
  from public.workspace_settings ws
  where ws.workspace_id = new.workspace_id;

  if coalesce(v_enabled, false) = false then
    return null;
  end if;

  -- Safely look up Vault secrets; if pg_net or vault isn't configured, never fail task save
  begin
    select decrypted_secret into v_project_url
      from vault.decrypted_secrets where name = 'project_url' limit 1;
    select decrypted_secret into v_secret
      from vault.decrypted_secrets where name = 'janitor_secret' limit 1;
  exception when others then
    return null;
  end;

  if v_project_url is null or v_secret is null then
    return null;
  end if;

  v_actor := coalesce(auth.uid(), new.updated_by, new.created_by);

  if tg_op = 'INSERT' then
    v_event := 'task_created';
  elsif new.owner_id is distinct from old.owner_id and new.status is distinct from old.status then
    v_event := 'task_owner_and_status_changed';
  elsif new.owner_id is distinct from old.owner_id then
    v_event := 'task_assigned';
  else
    v_event := 'task_status_changed';
  end if;

  v_payload := jsonb_build_object(
    'task_id', new.id,
    'workspace_id', new.workspace_id,
    'event', v_event,
    'actor_id', v_actor,
    'old_owner_id', case when tg_op = 'UPDATE' then old.owner_id else null end,
    'new_owner_id', new.owner_id,
    'old_status', case when tg_op = 'UPDATE' then old.status else null end,
    'new_status', new.status
  );

  begin
    perform net.http_post(
      url := v_project_url || '/functions/v1/notify-discord',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-janitor-secret', v_secret
      ),
      body := v_payload
    );
  exception when others then
    -- Async best-effort only; never break task saving
    null;
  end;

  return null;
end;
$$;

drop trigger if exists trg_tasks_notify_discord on public.tasks;
create trigger trg_tasks_notify_discord
  after insert or update on public.tasks
  for each row execute function public.notify_discord_on_task_change();
