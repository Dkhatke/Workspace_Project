import { jsonResponse } from '../_shared/cors.ts';
import { constantTimeEqual, createAdminClient } from '../_shared/supabase.ts';

interface DiscordTriggerPayload {
  task_id: string;
  workspace_id: string;
  event:
    | 'task_created'
    | 'task_assigned'
    | 'task_status_changed'
    | 'task_owner_and_status_changed';
  actor_id?: string | null;
  old_owner_id?: string | null;
  new_owner_id?: string | null;
  old_status?: string | null;
  new_status?: string | null;
}

const STATUS_LABELS: Record<string, string> = {
  todo: 'To-Do',
  working: 'Working on it',
  done: 'Done',
  stuck: 'Stuck',
};

const STATUS_COLORS: Record<string, number> = {
  todo: 0xc4c4c4,
  working: 0xfdab3d,
  done: 0x00c875,
  stuck: 0xdf2f4a,
};

async function postToDiscord(webhookUrl: string, body: unknown): Promise<void> {
  const send = () =>
    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  let res = await send();
  if (res.status === 429) {
    const data = await res.json().catch(() => ({}));
    const retrySec = typeof data.retry_after === 'number' ? data.retry_after : 1;
    const waitMs = Math.min(Math.max(retrySec * 1000, 200), 5000);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    res = await send();
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(`notify-discord: webhook returned ${res.status}: ${errText}`);
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const expectedSecret = Deno.env.get('JANITOR_SECRET');
  const providedSecret = req.headers.get('x-janitor-secret') ?? '';
  if (!expectedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const webhookUrl = Deno.env.get('DISCORD_WEBHOOK_URL')?.trim();
  if (!webhookUrl) {
    console.log('notify-discord: DISCORD_WEBHOOK_URL not set; skipping');
    return jsonResponse({ skipped: 'no_webhook_url' }, 200);
  }

  try {
    const payload = (await req.json()) as DiscordTriggerPayload;
    const adminClient = createAdminClient();

    const { data: settings } = await adminClient
      .from('workspace_settings')
      .select('discord_notifications_enabled, board_name')
      .eq('workspace_id', payload.workspace_id)
      .maybeSingle();

    if (!settings?.discord_notifications_enabled) {
      return jsonResponse({ skipped: 'disabled' }, 200);
    }

    const { data: task } = await adminClient
      .from('tasks')
      .select('id, title, status, due_date')
      .eq('id', payload.task_id)
      .maybeSingle();

    if (!task) {
      return jsonResponse({ skipped: 'task_not_found' }, 200);
    }

    const profileIds = [payload.actor_id, payload.new_owner_id].filter(
      (id): id is string => Boolean(id),
    );
    const nameMap = new Map<string, string>();
    if (profileIds.length > 0) {
      const { data: profiles } = await adminClient
        .from('profiles')
        .select('id, display_name')
        .in('id', profileIds);
      for (const p of profiles ?? []) {
        nameMap.set(p.id, p.display_name);
      }
    }

    const actorName = (payload.actor_id && nameMap.get(payload.actor_id)) || 'Someone';
    const ownerName =
      (payload.new_owner_id && nameMap.get(payload.new_owner_id)) || 'Unassigned';
    const statusLabel = STATUS_LABELS[task.status] ?? task.status;

    let description = `${actorName} updated **${task.title}**`;
    if (payload.event === 'task_created') {
      description = `${actorName} created **${task.title}**`;
    } else if (payload.event === 'task_assigned') {
      description = payload.new_owner_id
        ? `${actorName} assigned **${task.title}** to ${ownerName}`
        : `${actorName} unassigned **${task.title}**`;
    } else if (payload.event === 'task_status_changed') {
      description = `${actorName} set **${task.title}** to ${statusLabel}`;
    } else if (payload.event === 'task_owner_and_status_changed') {
      description = `${actorName} assigned **${task.title}** to ${ownerName} and set status to ${statusLabel}`;
    }

    const appUrl = (Deno.env.get('ALLOWED_ORIGIN') ?? '').split(',')[0]?.trim();
    const fields = [
      { name: 'Status', value: statusLabel, inline: true },
      { name: 'Owner', value: ownerName, inline: true },
    ];
    if (task.due_date) {
      fields.push({ name: 'Due date', value: task.due_date, inline: true });
    }

    const embed: Record<string, unknown> = {
      title: settings.board_name ?? 'Workspace Task Update',
      description,
      color: STATUS_COLORS[task.status] ?? 0x579bfc,
      fields,
      timestamp: new Date().toISOString(),
    };
    if (appUrl && appUrl.startsWith('http')) {
      embed.url = `${appUrl.replace(/\/$/, '')}/?task=${task.id}`;
    }

    await postToDiscord(webhookUrl, {
      allowed_mentions: { parse: [] },
      embeds: [embed],
    });

    return jsonResponse({ ok: true }, 200);
  } catch (err) {
    console.error('notify-discord error:', err);
    return jsonResponse({ ok: false, error: 'handled_error' }, 200);
  }
});
