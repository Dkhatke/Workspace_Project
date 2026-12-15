import fs from 'node:fs/promises';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { createTestAssets, getAdminClient, getAnonClient } from './fixtures';

const ARTIFACTS_DIR = path.resolve(process.cwd(), 'e2e/artifacts');
const ASSETS_DIR = path.join(ARTIFACTS_DIR, 'assets');

interface TestSandbox {
  workspaceId: string;
  otherWorkspaceId: string;
  todoGroupId: string;
  completedGroupId: string;
  adminEmail: string;
  adminPassword: string;
  adminUserId: string;
  memberEmail: string;
  memberPassword: string;
  memberUserId: string;
  outsiderEmail: string;
  outsiderPassword: string;
  outsiderUserId: string;
  invitedEmail: string;
  createdUserIds: string[];
}

async function loginViaUi(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('TeamFlow Workspace Full E2E Suite', () => {
  let sandbox: TestSandbox;
  let assets: Awaited<ReturnType<typeof createTestAssets>>;

  test.beforeAll(async () => {
    await fs.mkdir(ARTIFACTS_DIR, { recursive: true });
    assets = await createTestAssets(ASSETS_DIR);

    const admin = getAdminClient();
    const runId = Date.now();
    const adminEmail = `e2e-admin-${runId}@test.local`;
    const adminPassword = `AdminPass!${runId}`;
    const memberEmail = `e2e-member-${runId}@test.local`;
    const memberPassword = `MemberPass!${runId}`;
    const outsiderEmail = `e2e-outsider-${runId}@test.local`;
    const outsiderPassword = `OutsiderPass!${runId}`;
    const invitedEmail = `e2e-invited-${runId}@test.local`;

    // Create dedicated test admin, active member, and outsider
    const [admRes, memRes, outRes] = await Promise.all([
      admin.auth.admin.createUser({
        email: adminEmail,
        password: adminPassword,
        email_confirm: true,
        user_metadata: { display_name: 'E2E Admin', must_change_password: false },
      }),
      admin.auth.admin.createUser({
        email: memberEmail,
        password: memberPassword,
        email_confirm: true,
        user_metadata: { display_name: 'E2E Member', must_change_password: false },
      }),
      admin.auth.admin.createUser({
        email: outsiderEmail,
        password: outsiderPassword,
        email_confirm: true,
        user_metadata: { display_name: 'E2E Outsider', must_change_password: false },
      }),
    ]);

    if (admRes.error || !admRes.data.user) {
      throw admRes.error ?? new Error('Failed to create E2E admin');
    }
    if (memRes.error || !memRes.data.user) {
      throw memRes.error ?? new Error('Failed to create E2E member');
    }
    if (outRes.error || !outRes.data.user) {
      throw outRes.error ?? new Error('Failed to create E2E outsider');
    }

    await admin.from('profiles').upsert([
      {
        id: admRes.data.user.id,
        display_name: 'E2E Admin',
        email: adminEmail,
        must_change_password: false,
      },
      {
        id: memRes.data.user.id,
        display_name: 'E2E Member',
        email: memberEmail,
        must_change_password: false,
      },
      {
        id: outRes.data.user.id,
        display_name: 'E2E Outsider',
        email: outsiderEmail,
        must_change_password: false,
      },
    ]);

    const { data: ws1 } = await admin
      .from('workspaces')
      .insert({ name: `E2E Workspace ${runId}`, created_by: admRes.data.user.id })
      .select('id')
      .single();

    const { data: ws2 } = await admin
      .from('workspaces')
      .insert({
        name: `Outsider Workspace ${runId}`,
        created_by: outRes.data.user.id,
      })
      .select('id')
      .single();

    if (!ws1 || !ws2) throw new Error('Failed creating E2E workspaces');

    await admin.from('workspace_settings').insert([
      { workspace_id: ws1.id, board_name: 'E2E Board', retention_days: 90 },
      { workspace_id: ws2.id, board_name: 'Outsider Board', retention_days: 90 },
    ]);

    await admin.from('workspace_members').insert([
      { workspace_id: ws1.id, user_id: admRes.data.user.id, role: 'admin' },
      { workspace_id: ws1.id, user_id: memRes.data.user.id, role: 'member' },
      { workspace_id: ws2.id, user_id: outRes.data.user.id, role: 'admin' },
    ]);

    const { data: groups } = await admin
      .from('task_groups')
      .insert([
        { workspace_id: ws1.id, name: 'To-Do', color: '#579BFC', position: 1000 },
        { workspace_id: ws1.id, name: 'Completed', color: '#00C875', position: 2000 },
      ])
      .select('id, name');

    const { data: otherGroup } = await admin
      .from('task_groups')
      .insert({
        workspace_id: ws2.id,
        name: 'To-Do',
        color: '#579BFC',
        position: 1000,
      })
      .select('id')
      .single();

    const todoGroupId = groups!.find((g) => g.name === 'To-Do')!.id;

    await admin.from('tasks').insert([
      {
        workspace_id: ws1.id,
        group_id: todoGroupId,
        title: 'Seeded E2E Task',
      },
      {
        workspace_id: ws2.id,
        group_id: otherGroup!.id,
        title: 'Outsider Private Task',
      },
    ]);

    sandbox = {
      workspaceId: ws1.id,
      otherWorkspaceId: ws2.id,
      todoGroupId,
      completedGroupId: groups!.find((g) => g.name === 'Completed')!.id,
      adminEmail,
      adminPassword,
      adminUserId: admRes.data.user.id,
      memberEmail,
      memberPassword,
      memberUserId: memRes.data.user.id,
      outsiderEmail,
      outsiderPassword,
      outsiderUserId: outRes.data.user.id,
      invitedEmail,
      createdUserIds: [
        admRes.data.user.id,
        memRes.data.user.id,
        outRes.data.user.id,
      ],
    };
  });

  test.afterAll(async () => {
    const admin = getAdminClient();
    for (const wsId of [sandbox.workspaceId, sandbox.otherWorkspaceId]) {
      const { data: folders } = await admin.storage
        .from('task-attachments')
        .list(wsId);
      for (const entry of folders ?? []) {
        const subPath = `${wsId}/${entry.name}`;
        const { data: files } = await admin.storage
          .from('task-attachments')
          .list(subPath);
        if (files && files.length > 0) {
          await admin.storage
            .from('task-attachments')
            .remove(files.map((f) => `${subPath}/${f.name}`));
        }
      }
      await admin.from('workspaces').delete().eq('id', wsId);
    }

    const { data: prof } = await admin
      .from('profiles')
      .select('id')
      .eq('email', sandbox.invitedEmail)
      .maybeSingle();
    if (prof?.id && !sandbox.createdUserIds.includes(prof.id)) {
      sandbox.createdUserIds.push(prof.id);
    }

    for (const uid of sandbox.createdUserIds) {
      await admin.auth.admin.deleteUser(uid).catch(() => {});
    }
  });

  test('1-2. Admin creates member, member forced password change, login/logout & refresh', async ({
    browser,
  }) => {
    const adminCtx = await browser.newContext();
    const adminPage = await adminCtx.newPage();

    await loginViaUi(adminPage, sandbox.adminEmail, sandbox.adminPassword);
    await expect(
      adminPage.getByRole('heading', { name: 'E2E Board' }),
    ).toBeVisible();

    // Refresh persistence
    await adminPage.reload();
    await expect(
      adminPage.getByRole('heading', { name: 'E2E Board' }),
    ).toBeVisible();

    // Admin creates a member via UI
    await adminPage.getByRole('button', { name: 'Members' }).click();
    await adminPage.getByPlaceholder('Email address').fill(sandbox.invitedEmail);
    await adminPage.getByPlaceholder('Full name').fill('E2E Invited');
    await adminPage.getByRole('button', { name: 'Create member' }).click();

    await expect(adminPage.getByTestId('temp-password-banner')).toBeVisible({
      timeout: 15_000,
    });
    const tempPassword = (
      await adminPage.getByTestId('temp-password-value').innerText()
    ).trim();
    expect(tempPassword.length).toBeGreaterThanOrEqual(10);

    await adminPage.screenshot({
      path: path.join(ARTIFACTS_DIR, '01-admin-created-member.png'),
    });

    // Invited member logs in with temp password -> forced password change
    const invitedNewPw = `InvitedNewPass!${Date.now()}`;
    const memberCtx = await browser.newContext();
    const memberPage = await memberCtx.newPage();
    await loginViaUi(memberPage, sandbox.invitedEmail, tempPassword);

    await expect(
      memberPage.getByRole('heading', { name: 'Set your password' }),
    ).toBeVisible({ timeout: 10_000 });
    await memberPage.locator('#new-password').fill(invitedNewPw);
    await memberPage.locator('#confirm-password').fill(invitedNewPw);
    await memberPage
      .getByRole('button', { name: 'Save password & continue' })
      .click();

    await expect(
      memberPage.getByRole('heading', { name: 'E2E Board' }),
    ).toBeVisible({ timeout: 10_000 });

    // Sign out & sign back in with new password
    await memberPage.getByRole('button', { name: 'User menu' }).click();
    await memberPage.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(
      memberPage.getByRole('button', { name: 'Sign in' }),
    ).toBeVisible();

    await loginViaUi(memberPage, sandbox.invitedEmail, invitedNewPw);
    await expect(
      memberPage.getByRole('heading', { name: 'E2E Board' }),
    ).toBeVisible({ timeout: 10_000 });

    await adminCtx.close();
    await memberCtx.close();
  });

  test('3-12 & 17. Task CRUD, inline cells, attachments validation/upload/lightbox/download/delete, refresh', async ({
    page,
  }) => {
    await loginViaUi(page, sandbox.adminEmail, sandbox.adminPassword);
    await expect(page.getByRole('heading', { name: 'E2E Board' })).toBeVisible();

    const table = page.locator('table').first();

    // Quick add task
    await page.getByLabel('Add task to To-Do').fill('Quick Task Alpha');
    await page.getByLabel('Add task to To-Do').press('Enter');
    await expect(table.getByText('Quick Task Alpha')).toBeVisible({
      timeout: 10_000,
    });

    // New task modal with all fields + 2 attachments (JPG + PNG)
    await page.getByRole('button', { name: 'New task' }).click();
    const modal = page.getByRole('dialog');
    await modal.getByPlaceholder('What needs to get done?').fill('Modal Task Beta');
    await modal.locator('textarea').fill('Initial modal notes');

    // Reject invalid files inside modal (.gif, renamed .exe, >10 MB)
    const fileInput = modal.locator('input[type="file"]');
    await fileInput.setInputFiles(assets.gifPath);
    await expect(modal.getByText(/Only \.jpg, \.jpeg, and \.png/i)).toBeVisible();

    await fileInput.setInputFiles(assets.fakeExePath);
    await expect(modal.getByText(/do not match JPEG or PNG/i)).toBeVisible();

    await fileInput.setInputFiles(assets.hugePath);
    await expect(modal.getByText(/Max raw size is 10 MB/i)).toBeVisible();

    // Attach valid JPG + PNG
    await fileInput.setInputFiles([assets.jpgPath, assets.pngPath]);
    await expect(modal.getByText('sample.jpg')).toBeVisible();
    await expect(modal.getByText('sample.png')).toBeVisible();

    await modal.getByRole('button', { name: 'Create task' }).click();
    await expect(table.getByText('Modal Task Beta')).toBeVisible({
      timeout: 25_000,
    });

    // Edit status, owner, due date (past date -> overdue), notes, timeline in detail panel
    await page.getByLabel('Open details for Quick Task Alpha').click();
    const panel = page.getByRole('dialog', { name: 'Task details' });
    await expect(panel).toBeVisible();

    await panel.locator('select').nth(2).selectOption('working'); // status
    await panel.locator('select').nth(1).selectOption(sandbox.adminUserId); // owner
    await panel.locator('input[type="date"]').nth(0).fill('2020-01-10'); // overdue
    await panel.locator('input[type="date"]').nth(1).fill('2026-12-14'); // timeline start
    await panel.locator('input[type="date"]').nth(2).fill('2026-12-15'); // timeline end
    await panel.locator('textarea').fill('Updated detail notes');
    await expect(panel.getByText('Saved')).toBeVisible({ timeout: 10_000 });
    await panel.getByLabel('Close panel').click();

    // Verify overdue indicator + timeline pill + persistence after reload
    await expect(table.getByTestId('due-date-overdue')).toBeVisible();
    await expect(table.getByText('Dec 14 - 15')).toBeVisible();
    await page.reload();
    await expect(table.getByText('Quick Task Alpha')).toBeVisible({
      timeout: 10_000,
    });
    await expect(table.getByTestId('due-date-overdue')).toBeVisible();
    await expect(table.getByText('Dec 14 - 15')).toBeVisible();

    // Preview, open lightbox, download, and delete attachment from Modal Task Beta
    await page.getByLabel('Open details for Modal Task Beta').click();
    const betaPanel = page.getByRole('dialog', { name: 'Task details' });
    await expect(betaPanel.getByText('Attachments (2)')).toBeVisible({
      timeout: 10_000,
    });

    await betaPanel.getByLabel('Preview sample.jpg').click();
    const lightbox = page.getByRole('dialog', { name: 'Attachment preview' });
    await expect(lightbox).toBeVisible();

    // Download & check content is non-empty JPEG
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      lightbox.getByRole('link', { name: 'Download' }).click(),
    ]);
    const dlPath = await download.path();
    const dlBytes = await fs.readFile(dlPath!);
    expect(dlBytes[0]).toBe(0xff);
    expect(dlBytes[1]).toBe(0xd8);

    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '02-lightbox-preview.png'),
    });

    // Delete attachment via lightbox and verify gone from storage bucket
    const admin = getAdminClient();
    const { data: beforeRows } = await admin
      .from('task_attachments')
      .select('storage_path, thumb_path')
      .eq('workspace_id', sandbox.workspaceId)
      .eq('original_filename', 'sample.jpg')
      .single();

    await lightbox.getByRole('button', { name: 'Delete' }).click();
    await expect(lightbox).toBeHidden();
    await expect(betaPanel.getByText('Attachments (1)')).toBeVisible({
      timeout: 10_000,
    });

    if (beforeRows) {
      const folder = path.posix.dirname(beforeRows.storage_path);
      const { data: listed } = await admin.storage
        .from('task-attachments')
        .list(folder);
      const names = (listed ?? []).map((f) => `${folder}/${f.name}`);
      expect(names).not.toContain(beforeRows.storage_path);
      expect(names).not.toContain(beforeRows.thumb_path);
    }
  });

  test('13-14. Two-user real-time sync without refresh', async ({ browser }) => {
    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const page1 = await ctx1.newPage();
    const page2 = await ctx2.newPage();

    await loginViaUi(page1, sandbox.adminEmail, sandbox.adminPassword);
    await loginViaUi(page2, sandbox.memberEmail, sandbox.memberPassword);

    await expect(
      page1.getByRole('heading', { name: 'E2E Board' }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(
      page2.getByRole('heading', { name: 'E2E Board' }),
    ).toBeVisible({ timeout: 10_000 });

    const table1 = page1.locator('table').first();
    const table2 = page2.locator('table').first();

    // User 2 creates a task -> User 1 sees it without refresh
    await page2.getByLabel('Add task to To-Do').fill('Realtime Sync Task');
    await page2.getByLabel('Add task to To-Do').press('Enter');
    await expect(table1.getByText('Realtime Sync Task')).toBeVisible({
      timeout: 10_000,
    });

    // User 2 changes its status -> User 1 sees updated status without refresh
    const row2 = table2.locator('tr', { hasText: 'Realtime Sync Task' });
    await row2.getByLabel(/Status:/).click();
    await page2.getByRole('menuitem', { name: 'Stuck' }).click();

    const row1 = table1.locator('tr', { hasText: 'Realtime Sync Task' });
    await expect(row1.getByLabel('Status: Stuck')).toBeVisible({
      timeout: 10_000,
    });

    await page1.screenshot({
      path: path.join(ARTIFACTS_DIR, '03-realtime-sync.png'),
    });

    await ctx1.close();
    await ctx2.close();
  });

  test('15. Authorization: unauthenticated, outsider cross-tenant isolation, member admin-guard', async () => {
    const anon = getAnonClient();
    const { data: anonTasks } = await anon.from('tasks').select('*');
    expect(anonTasks ?? []).toEqual([]);

    const { data: anonBucket } = await anon.storage
      .from('task-attachments')
      .list(sandbox.workspaceId);
    expect(anonBucket ?? []).toEqual([]);

    // Outsider client logs in
    const outsiderClient = getAnonClient();
    await outsiderClient.auth.signInWithPassword({
      email: sandbox.outsiderEmail,
      password: sandbox.outsiderPassword,
    });

    const { data: crossTasks } = await outsiderClient
      .from('tasks')
      .select('*')
      .eq('workspace_id', sandbox.workspaceId);
    expect(crossTasks ?? []).toEqual([]);

    const { error: crossInsertErr } = await outsiderClient.from('tasks').insert({
      workspace_id: sandbox.workspaceId,
      group_id: sandbox.todoGroupId,
      title: 'Cross-tenant attack',
    });
    expect(crossInsertErr).not.toBeNull();

    // Non-admin member cannot call admin-create-member Edge Function
    const memberClient = getAnonClient();
    const { data: memSign } = await memberClient.auth.signInWithPassword({
      email: sandbox.memberEmail,
      password: sandbox.memberPassword,
    });
    expect(memSign.session).not.toBeNull();

    const fnUrl = `${process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL}/functions/v1/admin-create-member`;
    const res = await fetch(fnUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: process.env.VITE_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${memSign.session!.access_token}`,
      },
      body: JSON.stringify({
        workspace_id: sandbox.workspaceId,
        email: 'hacker@test.local',
        display_name: 'Hacker',
        role: 'admin',
      }),
    });
    expect(res.status).toBe(403);
  });

  test('16. Retention janitor expiration, idempotency, UI expired placeholder, and delete queue', async ({
    page,
  }) => {
    const admin = getAdminClient();
    const janitorSecret = process.env.JANITOR_SECRET;
    test.skip(!janitorSecret, 'JANITOR_SECRET not set in .env.local');

    // Upload a real object and insert an attachment row with expires_at in the past
    const { data: task } = await admin
      .from('tasks')
      .insert({
        workspace_id: sandbox.workspaceId,
        group_id: sandbox.todoGroupId,
        title: 'Retention Check Task',
      })
      .select('id')
      .single();

    const attId = crypto.randomUUID();
    const storagePath = `${sandbox.workspaceId}/${task!.id}/${attId}.jpg`;
    const thumbPath = `${sandbox.workspaceId}/${task!.id}/${attId}_thumb.jpg`;
    const jpgBuf = await fs.readFile(assets.jpgPath);

    await admin.storage.from('task-attachments').upload(storagePath, jpgBuf, {
      contentType: 'image/jpeg',
    });
    await admin.storage.from('task-attachments').upload(thumbPath, jpgBuf, {
      contentType: 'image/jpeg',
    });

    await admin.from('task_attachments').insert({
      id: attId,
      task_id: task!.id,
      workspace_id: sandbox.workspaceId,
      original_filename: 'old-receipt.jpg',
      storage_path: storagePath,
      thumb_path: thumbPath,
      mime_type: 'image/jpeg',
      file_size: jpgBuf.length * 2,
      state: 'ready',
    });

    await admin
      .from('task_attachments')
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('id', attId);

    const janitorUrl = `${process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL}/functions/v1/storage-janitor`;
    const callJanitor = () =>
      fetch(janitorUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-janitor-secret': janitorSecret!,
        },
        body: '{}',
      });

    const res1 = await callJanitor();
    expect(res1.status).toBe(200);
    const json1 = await res1.json();
    expect(json1.expired).toBeGreaterThanOrEqual(1);
    expect(json1.removed).toBeGreaterThanOrEqual(2);

    // Second call (idempotency)
    const res2 = await callJanitor();
    expect(res2.status).toBe(200);
    const json2 = await res2.json();
    expect(json2.failed).toBe(0);

    const { data: attRow } = await admin
      .from('task_attachments')
      .select('state')
      .eq('id', attId)
      .single();
    expect(attRow?.state).toBe('expired');

    const { data: remainingFiles } = await admin.storage
      .from('task-attachments')
      .list(`${sandbox.workspaceId}/${task!.id}`);
    expect(remainingFiles ?? []).toEqual([]);

    // Verify UI shows "Image expired" placeholder
    await loginViaUi(page, sandbox.adminEmail, sandbox.adminPassword);
    await page.getByLabel('Open details for Retention Check Task').click();
    await expect(
      page.getByTestId('expired-attachment-placeholder'),
    ).toBeVisible({ timeout: 10_000 });
  });

  test('18. Mobile viewport (<768px) card layout', async ({ browser }) => {
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await mobileCtx.newPage();

    await loginViaUi(page, sandbox.adminEmail, sandbox.adminPassword);
    await expect(
      page.locator('.md\\:hidden').getByText('Seeded E2E Task'),
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('table').first()).toBeHidden();

    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, '04-mobile-cards.png'),
    });

    await mobileCtx.close();
  });
});
