-- SQL-level RLS & isolation tests
-- Can be run inside a transaction (`begin; ... rollback;`) against local or staging Postgres
-- to verify that anonymous callers and non-members get zero rows and cannot mutate or cross-tenant write.

begin;

-- Setup two isolated workspaces and three test users in auth.users
insert into auth.users (id, instance_id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, aud, role)
values
  ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'rls-admin@test.local', 'hash', now(), '{"display_name":"Admin A","must_change_password":false}'::jsonb, 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', '00000000-0000-0000-0000-000000000000', 'rls-member@test.local', 'hash', now(), '{"display_name":"Member A","must_change_password":false}'::jsonb, 'authenticated', 'authenticated'),
  ('33333333-3333-3333-3333-333333333333', '00000000-0000-0000-0000-000000000000', 'rls-outsider@test.local', 'hash', now(), '{"display_name":"Outsider B","must_change_password":false}'::jsonb, 'authenticated', 'authenticated')
on conflict (id) do nothing;

insert into public.workspaces (id, name, created_by)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Workspace A', '11111111-1111-1111-1111-111111111111'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Workspace B', '33333333-3333-3333-3333-333333333333')
on conflict (id) do nothing;

insert into public.workspace_settings (workspace_id, board_name)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Board A'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Board B')
on conflict (workspace_id) do nothing;

insert into public.workspace_members (workspace_id, user_id, role)
values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'admin'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'member'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'admin')
on conflict do nothing;

insert into public.task_groups (id, workspace_id, name, color, position)
values
  ('aaaa1111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'To-Do', '#579BFC', 1000),
  ('bbbb1111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'To-Do B', '#579BFC', 1000)
on conflict (id) do nothing;

insert into public.tasks (id, workspace_id, group_id, title)
values
  ('aaaa2222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaa1111-1111-1111-1111-111111111111', 'Secret Task A')
on conflict (id) do nothing;

-- 1. Test anonymous caller gets 0 rows
set local role anon;
set local request.jwt.claims = '{}';

do $$
declare
  v_count int;
begin
  select count(*) into v_count from public.tasks;
  if v_count <> 0 then
    raise exception 'FAIL: anon could read % tasks', v_count;
  end if;

  select count(*) into v_count from public.task_groups;
  if v_count <> 0 then
    raise exception 'FAIL: anon could read % task_groups', v_count;
  end if;

  select count(*) into v_count from public.profiles;
  if v_count <> 0 then
    raise exception 'FAIL: anon could read % profiles', v_count;
  end if;
end $$;

-- 2. Test Outsider B (authenticated, member of Workspace B only) cannot read or write Workspace A
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';

do $$
declare
  v_count int;
  v_blocked boolean := false;
begin
  select count(*) into v_count
  from public.tasks
  where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  if v_count <> 0 then
    raise exception 'FAIL: outsider read % tasks from Workspace A', v_count;
  end if;

  -- Try cross-workspace insert into Workspace A
  begin
    insert into public.tasks (workspace_id, group_id, title)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaa1111-1111-1111-1111-111111111111', 'Injected');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: outsider was able to insert into Workspace A';
  end if;

  -- Try reading storage_delete_queue
  select count(*) into v_count from public.storage_delete_queue;
  if v_count <> 0 then
    raise exception 'FAIL: authenticated user could read storage_delete_queue';
  end if;
end $$;

-- 3. Test Member A (non-admin) cannot update workspace_settings or insert workspace_members
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';

do $$
declare
  v_count int;
  v_blocked boolean := false;
begin
  select count(*) into v_count
  from public.tasks
  where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  if v_count <> 1 then
    raise exception 'FAIL: member expected 1 task, got %', v_count;
  end if;

  update public.workspace_settings
     set retention_days = 1
   where workspace_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
  get diagnostics v_count = row_count;
  if v_count <> 0 then
    raise exception 'FAIL: non-admin updated workspace_settings';
  end if;

  begin
    insert into public.workspace_members (workspace_id, user_id, role)
    values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '33333333-3333-3333-3333-333333333333', 'admin');
  exception when insufficient_privilege then
    v_blocked := true;
  end;
  if not v_blocked then
    raise exception 'FAIL: member was able to insert into workspace_members';
  end if;
end $$;

reset role;
rollback;
