import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

function requireEnv(name: string): string {
  const val = process.env[name]?.trim();
  if (!val) {
    throw new Error(`Missing required environment variable in .env.local: ${name}`);
  }
  return val;
}

async function main() {
  const supabaseUrl = requireEnv('SUPABASE_URL');
  const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
  const adminEmail = requireEnv('ADMIN_EMAIL').toLowerCase();
  const adminName = process.env.ADMIN_NAME?.trim() || 'Workspace Admin';
  const adminPassword = requireEnv('ADMIN_PASSWORD');
  const workspaceName = process.env.WORKSPACE_NAME?.trim() || 'Team Workspace';
  const boardName = process.env.BOARD_NAME?.trim() || 'Main Board';

  if (adminPassword.length < 10) {
    throw new Error('ADMIN_PASSWORD must be at least 10 characters');
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Create or find admin user
  let adminUserId: string | null = null;
  const { data: createdUser, error: createErr } =
    await supabase.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      user_metadata: {
        display_name: adminName,
        must_change_password: false,
      },
    });

  if (createdUser.user) {
    adminUserId = createdUser.user.id;
    console.log(`Created admin user: ${adminEmail} (${adminUserId})`);
  } else if (createErr?.message?.toLowerCase().includes('already')) {
    const { data: usersPage, error: listErr } =
      await supabase.auth.admin.listUsers({ perPage: 200 });
    if (listErr) throw listErr;
    const existing = usersPage.users.find(
      (u) => u.email?.toLowerCase() === adminEmail,
    );
    if (!existing) {
      throw new Error(`Admin user ${adminEmail} exists but could not be listed`);
    }
    adminUserId = existing.id;
    console.log(`Found existing admin user: ${adminEmail} (${adminUserId})`);
  } else {
    throw new Error(`Failed to create admin user: ${createErr?.message}`);
  }

  // Ensure profile exists with must_change_password = false
  const { error: profileErr } = await supabase.from('profiles').upsert(
    {
      id: adminUserId,
      display_name: adminName,
      email: adminEmail,
      must_change_password: false,
    },
    { onConflict: 'id' },
  );
  if (profileErr) throw profileErr;

  // 2. Check if admin already belongs to a workspace
  const { data: existingMembership, error: memberCheckErr } = await supabase
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', adminUserId)
    .limit(1)
    .maybeSingle();
  if (memberCheckErr) throw memberCheckErr;

  if (existingMembership) {
    console.log(
      `Admin already belongs to workspace ${existingMembership.workspace_id}. Skipping workspace creation.`,
    );
    return;
  }

  // 3. Create workspace
  const { data: workspace, error: wsErr } = await supabase
    .from('workspaces')
    .insert({ name: workspaceName, created_by: adminUserId })
    .select('id, name')
    .single();
  if (wsErr || !workspace) throw wsErr ?? new Error('Failed to create workspace');

  // 4. Create workspace_settings
  const { error: settingsErr } = await supabase.from('workspace_settings').insert({
    workspace_id: workspace.id,
    retention_days: 90,
    storage_quota_bytes: 1073741824,
    board_name: boardName,
    discord_notifications_enabled: false,
  });
  if (settingsErr) throw settingsErr;

  // 5. Add admin membership
  const { error: memberErr } = await supabase.from('workspace_members').insert({
    workspace_id: workspace.id,
    user_id: adminUserId,
    role: 'admin',
  });
  if (memberErr) throw memberErr;

  // 6. Create default groups (To-Do blue, Completed green)
  const { error: groupsErr } = await supabase.from('task_groups').insert([
    {
      workspace_id: workspace.id,
      name: 'To-Do',
      color: '#579BFC',
      position: 1000,
    },
    {
      workspace_id: workspace.id,
      name: 'Completed',
      color: '#00C875',
      position: 2000,
    },
  ]);
  if (groupsErr) throw groupsErr;

  console.log(`Bootstrap complete! Workspace "${workspace.name}" (${workspace.id}) ready.`);
}

main().catch((err) => {
  console.error('bootstrap-admin failed:', err);
  process.exit(1);
});
