import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  generateTempPassword,
  HttpError,
  requireWorkspaceAdmin,
} from '../_shared/supabase.ts';

const ResetPasswordSchema = z.object({
  workspace_id: z.string().uuid(),
  user_id: z.string().uuid(),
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
    const parsed = ResetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(
        { error: 'Invalid input', details: parsed.error.flatten() },
        400,
        corsHeaders,
      );
    }

    const { workspace_id, user_id } = parsed.data;
    const { adminClient } = await requireWorkspaceAdmin(req, workspace_id);

    const { data: targetMember, error: memberCheckErr } = await adminClient
      .from('workspace_members')
      .select('user_id')
      .eq('workspace_id', workspace_id)
      .eq('user_id', user_id)
      .maybeSingle();

    if (memberCheckErr) {
      return jsonResponse({ error: memberCheckErr.message }, 500, corsHeaders);
    }
    if (!targetMember) {
      return jsonResponse(
        { error: 'Target user is not a member of this workspace' },
        404,
        corsHeaders,
      );
    }

    const tempPassword = generateTempPassword(14);

    const { error: authErr } = await adminClient.auth.admin.updateUserById(
      user_id,
      { password: tempPassword },
    );

    if (authErr) {
      return jsonResponse({ error: authErr.message }, 400, corsHeaders);
    }

    const { error: profileErr } = await adminClient
      .from('profiles')
      .update({ must_change_password: true })
      .eq('id', user_id);

    if (profileErr) {
      return jsonResponse({ error: profileErr.message }, 500, corsHeaders);
    }

    return jsonResponse({ user_id, temp_password: tempPassword }, 200, corsHeaders);
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status, corsHeaders);
    }
    const message = err instanceof Error ? err.message : 'Internal error';
    return jsonResponse({ error: message }, 500, corsHeaders);
  }
});
