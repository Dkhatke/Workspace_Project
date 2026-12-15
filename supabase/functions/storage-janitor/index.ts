import { jsonResponse } from '../_shared/cors.ts';
import { constantTimeEqual, createAdminClient } from '../_shared/supabase.ts';

const BUCKET = 'task-attachments';
const BATCH_LIMIT = 500;

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const expectedSecret = Deno.env.get('JANITOR_SECRET');
  const providedSecret = req.headers.get('x-janitor-secret') ?? '';

  if (!expectedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const adminClient = createAdminClient();
  const nowIso = new Date().toISOString();
  const abandonedCutoffIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  // 1. Mark expired attachments (expires_at < now) OR abandoned pending uploads (> 1 hour)
  const { data: expiredRows, error: expireErr } = await adminClient
    .from('task_attachments')
    .update({ state: 'expired', deleted_at: nowIso })
    .in('state', ['pending', 'ready'])
    .or(`expires_at.lt.${nowIso},and(state.eq.pending,uploaded_at.lt.${abandonedCutoffIso})`)
    .select('id, storage_path, thumb_path');

  if (expireErr) {
    console.error('storage-janitor: expire query failed', expireErr);
    return jsonResponse({ error: expireErr.message }, 500);
  }

  const expiredCount = expiredRows?.length ?? 0;

  if (expiredCount > 0) {
    const queuePaths: Array<{ path: string }> = [];
    for (const row of expiredRows ?? []) {
      if (row.storage_path) queuePaths.push({ path: row.storage_path });
      if (row.thumb_path) queuePaths.push({ path: row.thumb_path });
    }

    if (queuePaths.length > 0) {
      const { error: enqueueErr } = await adminClient
        .from('storage_delete_queue')
        .upsert(queuePaths, { onConflict: 'path', ignoreDuplicates: true });

      if (enqueueErr) {
        console.error('storage-janitor: enqueue failed', enqueueErr);
        return jsonResponse({ error: enqueueErr.message }, 500);
      }
    }
  }

  // 2. Drain storage_delete_queue (up to 500 paths)
  const { data: queuedItems, error: queueReadErr } = await adminClient
    .from('storage_delete_queue')
    .select('id, path, attempts')
    .order('id', { ascending: true })
    .limit(BATCH_LIMIT);

  if (queueReadErr) {
    console.error('storage-janitor: queue read failed', queueReadErr);
    return jsonResponse({ error: queueReadErr.message }, 500);
  }

  let removedCount = 0;
  let failedCount = 0;

  if (queuedItems && queuedItems.length > 0) {
    const validItems = queuedItems.filter((item) => item.path && item.path.trim().length > 0);
    const paths = validItems.map((item) => item.path);

    if (paths.length > 0) {
      const { error: removeErr } = await adminClient.storage
        .from(BUCKET)
        .remove(paths);

      if (!removeErr) {
        const idsToDelete = queuedItems.map((item) => item.id);
        const { error: deleteQueueErr } = await adminClient
          .from('storage_delete_queue')
          .delete()
          .in('id', idsToDelete);

        if (deleteQueueErr) {
          console.error('storage-janitor: queue delete failed', deleteQueueErr);
          failedCount += paths.length;
        } else {
          removedCount = paths.length;
        }
      } else {
        console.error('storage-janitor: storage.remove failed', removeErr);
        failedCount += paths.length;
        for (const item of validItems) {
          await adminClient
            .from('storage_delete_queue')
            .update({ attempts: (item.attempts ?? 0) + 1 })
            .eq('id', item.id);
        }
      }
    }
  }

  const summary = {
    expired: expiredCount,
    removed: removedCount,
    failed: failedCount,
  };
  console.log('storage-janitor summary:', JSON.stringify(summary));

  return jsonResponse(summary, 200);
});
