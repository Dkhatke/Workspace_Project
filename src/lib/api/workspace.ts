import { supabase } from '@/lib/supabase';
import type {
  Profile,
  WorkspaceContextData,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSettings,
} from '@/types/board';

export async function fetchMyWorkspaceContext(
  userId: string,
): Promise<WorkspaceContextData | null> {
  const { data: memberRow, error: memberErr } = await supabase
    .from('workspace_members')
    .select('workspace_id, role')
    .eq('user_id', userId)
    .order('joined_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (memberErr) throw new Error(memberErr.message);
  if (!memberRow) return null;

  const [{ data: workspace, error: wsErr }, { data: settings, error: setErr }] =
    await Promise.all([
      supabase
        .from('workspaces')
        .select('*')
        .eq('id', memberRow.workspace_id)
        .single(),
      supabase
        .from('workspace_settings')
        .select('*')
        .eq('workspace_id', memberRow.workspace_id)
        .single(),
    ]);

  if (wsErr) throw new Error(wsErr.message);
  if (setErr) throw new Error(setErr.message);

  return {
    workspace,
    settings,
    myRole: memberRow.role as WorkspaceRole,
  };
}

export async function updateWorkspaceName(workspaceId: string, name: string) {
  const { data, error } = await supabase
    .from('workspaces')
    .update({ name: name.trim() })
    .eq('id', workspaceId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateWorkspaceSettings(
  workspaceId: string,
  patch: Partial<
    Pick<
      WorkspaceSettings,
      'board_name' | 'retention_days' | 'chat_link' | 'discord_notifications_enabled'
    >
  >,
): Promise<WorkspaceSettings> {
  const { data, error } = await supabase
    .from('workspace_settings')
    .update(patch)
    .eq('workspace_id', workspaceId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchWorkspaceMembers(
  workspaceId: string,
): Promise<WorkspaceMember[]> {
  const { data: memberships, error: memErr } = await supabase
    .from('workspace_members')
    .select('workspace_id, user_id, role, joined_at')
    .eq('workspace_id', workspaceId)
    .order('joined_at', { ascending: true });

  if (memErr) throw new Error(memErr.message);
  if (!memberships || memberships.length === 0) return [];

  const userIds = memberships.map((m) => m.user_id);
  const { data: profiles, error: profErr } = await supabase
    .from('profiles')
    .select('*')
    .in('id', userIds);

  if (profErr) throw new Error(profErr.message);

  const profileMap = new Map<string, Profile>();
  for (const p of profiles ?? []) {
    profileMap.set(p.id, p);
  }

  return memberships
    .map((m) => {
      const profile = profileMap.get(m.user_id);
      if (!profile) return null;
      return {
        workspace_id: m.workspace_id,
        user_id: m.user_id,
        role: m.role as WorkspaceRole,
        joined_at: m.joined_at,
        profile,
      };
    })
    .filter((m): m is WorkspaceMember => m !== null);
}

async function invokeAdminFunction<T>(
  fnName: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    throw new Error('Not authenticated');
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  const res = await fetch(`${supabaseUrl}/functions/v1/${fnName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json as T;
}

export async function adminCreateMember(input: {
  workspace_id: string;
  email: string;
  display_name: string;
  role: WorkspaceRole;
}): Promise<{
  user_id: string;
  email: string;
  display_name: string;
  role: WorkspaceRole;
  temp_password: string;
}> {
  return invokeAdminFunction('admin-create-member', input);
}

export async function adminResetMemberPassword(input: {
  workspace_id: string;
  user_id: string;
}): Promise<{ user_id: string; temp_password: string }> {
  return invokeAdminFunction('admin-reset-password', input);
}

export async function adminRemoveMember(input: {
  workspace_id: string;
  user_id: string;
}): Promise<{ ok: boolean; user_id: string; banned: boolean }> {
  return invokeAdminFunction('admin-remove-member', {
    ...input,
    action: 'remove',
  });
}

export async function adminSetMemberRole(input: {
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
}): Promise<{ ok: boolean; user_id: string; role: WorkspaceRole }> {
  return invokeAdminFunction('admin-remove-member', {
    ...input,
    action: 'set_role',
  });
}
