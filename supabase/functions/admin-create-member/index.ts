import { z } from 'https://esm.sh/zod@3.24.2';
import { getCorsHeaders, jsonResponse } from '../_shared/cors.ts';
import {
  generateTempPassword,
  HttpError,
  requireWorkspaceAdmin,
} from '../_shared/supabase.ts';

const CreateMemberSchema = z.object({
  workspace_id: z.string().uuid(),
  email: z.string().trim().email().max(255),
  display_name: z.string().trim().min(1).max(100),
  role: z.enum(['admin', 'member']).default('member'),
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
    const parsed = CreateMemberSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(
        { error: 'Invalid input', details: parsed.error.flatten() },
        400,
        corsHeaders,
      );
    }

    const { workspace_id, email, display_name, role } = parsed.data;
    const normalizedEmail = email.toLowerCase();
    const { adminClient } = await requireWorkspaceAdmin(req, workspace_id);

    const tempPassword = generateTempPassword(14);

    const { data: created, error: createErr } =
      await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          display_name,
          must_change_password: true,
        },
      });

    if (createErr || !created.user) {
      const status = createErr?.message?.toLowerCase().includes('already')
        ? 409
        : 400;
      return jsonResponse(
        { error: createErr?.message ?? 'Failed to create user' },
        status,
        corsHeaders,
      );
    }

    const userId = created.user.id;

    // Ensure profile exists with exact display_name and must_change_password=true
    const { error: profileErr } = await adminClient
      .from('profiles')
      .upsert(
        {
          id: userId,
          display_name,
          email: normalizedEmail,
          must_change_password: true,
        },
        { onConflict: 'id' },
      );

    if (profileErr) {
      await adminClient.auth.admin.deleteUser(userId);
      return jsonResponse(
        { error: `Failed to initialize profile: ${profileErr.message}` },
        500,
        corsHeaders,
      );
    }

    const { error: memberErr } = await adminClient
      .from('workspace_members')
      .insert({
        workspace_id,
        user_id: userId,
        role,
      });

    if (memberErr) {
      await adminClient.auth.admin.deleteUser(userId);
      return jsonResponse(
        { error: `Failed to add workspace membership: ${memberErr.message}` },
        500,
        corsHeaders,
      );
    }

    return jsonResponse(
      {
        user_id: userId,
        email: normalizedEmail,
        display_name,
        role,
        temp_password: tempPassword,
      },
      201,
      corsHeaders,
    );
  } catch (err) {
    if (err instanceof HttpError) {
      return jsonResponse({ error: err.message }, err.status, corsHeaders);
    }
    const message = err instanceof Error ? err.message : 'Internal error';
    return jsonResponse({ error: message }, 500, corsHeaders);
  }
});
