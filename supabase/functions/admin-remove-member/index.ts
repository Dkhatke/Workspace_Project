import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import { HttpError, requireWorkspaceAdmin } from '../_shared/supabase.ts';

const MemberActionSchema = z.object({
  workspace_id: z.string().uuid(),
  user_id: z.string().uuid(),
  action: z.enum(['remove', 'set_role']).default('remove'),
  role: z.enum(['admin', 'member']).optional(),
});

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders);
  }

  try {
    const body = await req.json();
    const parsed = MemberActionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(
        { error: 'Invalid input', details: parsed.error.flatten() },
        400,
        corsHeaders,
      );
    }

    const { workspace_id, user_id, action, role } = parsed.data;
    const { adminClient } = await requireWorkspaceAdmin(req, workspace_id);

    const { data: targetMember, error: targetErr } = await adminClient
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspace_id)
      .eq('user_id', user_id)
      .maybeSingle();

    if (targetErr) {
      return jsonResponse({ error: targetErr.message }, 500, corsHeaders);
    }
    if (!targetMember) {
      return jsonResponse(
        { error: 'Target user is not a member of this workspace' },
        404,
        corsHeaders,
      );
    }

    const willLeaveAdminRole =
      targetMember.role === 'admin' &&
      (action === 'remove' || (action === 'set_role' && role === 'member'));

    if (willLeaveAdminRole) {
      const { count: adminCount, error: countErr } = await adminClient
        .from('workspace_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('workspace_id', workspace_id)
        .eq('role', 'admin');

      if (countErr) {
        return jsonResponse({ error: countErr.message }, 500, corsHeaders);
      }
      if ((adminCount ?? 0) <= 1) {
        return jsonResponse(
          { error: 'Cannot remove or demote the last workspace admin' },
          400,
          corsHeaders,
        );
      }
    }

    if (action === 'set_role') {
      if (!role) {
        return jsonResponse(
          { error: 'role is required when action is set_role' },
          400,
          corsHeaders,
        );
      }

      const { error: updateErr } = await adminClient
        .from('workspace_members')
        .update({ role })
        .eq('workspace_id', workspace_id)
        .eq('user_id', user_id);

      if (updateErr) {
        return jsonResponse({ error: updateErr.message }, 500, corsHeaders);
      }

      return jsonResponse({ ok: true, user_id, role }, 200, corsHeaders);
    }

    // Remove member: unassign their tasks in this workspace first
    const { error: unassignErr } = await adminClient
      .from('tasks')
      .update({ owner_id: null })
      .eq('workspace_id', workspace_id)
      .eq('owner_id', user_id);

    if (unassignErr) {
      return jsonResponse({ error: unassignErr.message }, 500, corsHeaders);
    }

    const { error: deleteErr } = await adminClient
      .from('workspace_members')
      .delete()
      .eq('workspace_id', workspace_id)
      .eq('user_id', user_id);

    if (deleteErr) {
      return jsonResponse({ error: deleteErr.message }, 500, corsHeaders);
    }

    // Ban auth user if they no longer belong to any workspace
    const { count: remainingWorkspaces } = await adminClient
      .from('workspace_members')
      .select('workspace_id', { count: 'exact', head: true })
      .eq('user_id', user_id);

    let banned = false;
    if ((remainingWorkspaces ?? 0) === 0) {
      const { error: banErr } = await adminClient.auth.admin.updateUserById(
        user_id,
        { ban_duration: '876000h' },
      );
      if (!banErr) {
        banned = true;
      }
    }

    return jsonResponse({ ok: true, user_id, banned }, 200, corsHeaders);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status, corsHeaders);
    }
    const message = err instanceof Error ? err.message : 'Internal error';
    return jsonResponse({ error: message }, 500, corsHeaders);
  }
});
