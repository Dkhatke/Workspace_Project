import { supabase } from '@/lib/supabase';
import { prepareImageForUpload } from '@/lib/image';
import { storageProvider } from '@/lib/storage';
import type { TaskAttachment } from '@/types/board';

export async function fetchWorkspaceAttachments(
  workspaceId: string,
): Promise<TaskAttachment[]> {
  const { data, error } = await supabase
    .from('task_attachments')
    .select('*')
    .eq('workspace_id', workspaceId)
    .in('state', ['ready', 'expired'])
    .order('uploaded_at', { ascending: true });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchStorageUsageBytes(
  workspaceId: string,
): Promise<number> {
  const { data, error } = await supabase
    .from('task_attachments')
    .select('file_size')
    .eq('workspace_id', workspaceId)
    .in('state', ['pending', 'ready']);

  if (error) throw new Error(error.message);
  return (data ?? []).reduce((acc, row) => acc + (row.file_size || 0), 0);
}

export async function uploadTaskAttachment(params: {
  workspaceId: string;
  taskId: string;
  file: File;
  quotaBytes: number;
  currentUsedBytes: number;
  onProgress?: (percent: number) => void;
}): Promise<TaskAttachment> {
  const { workspaceId, taskId, file, quotaBytes, currentUsedBytes, onProgress } =
    params;

  // Enforce 95% hard stop before compression/upload
  if (quotaBytes > 0 && currentUsedBytes / quotaBytes >= 0.95) {
    throw new Error(
      'Workspace storage is at 95% capacity. Delete old files or lower retention before uploading.',
    );
  }

  onProgress?.(5);
  const prepared = await prepareImageForUpload(file);

  if (
    quotaBytes > 0 &&
    (currentUsedBytes + prepared.totalSize) / quotaBytes >= 0.95
  ) {
    throw new Error(
      'This upload would push workspace storage above 95% capacity. Please free up space first.',
    );
  }

  const attachmentId = crypto.randomUUID();
  const storagePath = `${workspaceId}/${taskId}/${attachmentId}.${prepared.ext}`;
  const thumbPath = `${workspaceId}/${taskId}/${attachmentId}_thumb.jpg`;

  // Step 2: Insert pending row (RLS checked; trigger sets expires_at)
  const { data: insertedRow, error: insertErr } = await supabase
    .from('task_attachments')
    .insert({
      id: attachmentId,
      task_id: taskId,
      workspace_id: workspaceId,
      original_filename: prepared.originalFilename,
      storage_path: storagePath,
      thumb_path: thumbPath,
      mime_type: prepared.mimeType,
      file_size: prepared.totalSize,
      state: 'pending',
    })
    .select('*')
    .single();

  if (insertErr || !insertedRow) {
    throw new Error(insertErr?.message ?? 'Failed to register attachment');
  }

  try {
    // Step 3: Upload main image and thumbnail via signed upload URLs with progress
    const [mainSigned, thumbSigned] = await Promise.all([
      storageProvider.createSignedUploadUrl(storagePath),
      storageProvider.createSignedUploadUrl(thumbPath),
    ]);

    await storageProvider.uploadWithProgress(
      mainSigned.signedUrl,
      prepared.mainBlob,
      prepared.mimeType,
      (pct) => onProgress?.(Math.max(10, Math.min(90, Math.round(pct * 0.85)))),
    );

    await storageProvider.uploadWithProgress(
      thumbSigned.signedUrl,
      prepared.thumbBlob,
      'image/jpeg',
      () => onProgress?.(95),
    );

    // Step 4: Mark ready
    const { data: readyRow, error: readyErr } = await supabase
      .from('task_attachments')
      .update({ state: 'ready' })
      .eq('id', attachmentId)
      .select('*')
      .single();

    if (readyErr || !readyRow) {
      throw new Error(readyErr?.message ?? 'Failed to finalize attachment');
    }

    onProgress?.(100);
    return readyRow;
  } catch (err) {
    // Clean up pending row; DB delete trigger enqueues any partial files for removal
    await supabase.from('task_attachments').delete().eq('id', attachmentId);
    throw err;
  }
}

export async function deleteTaskAttachment(
  attachment: TaskAttachment,
): Promise<void> {
  // 1. Delete DB row (AFTER DELETE trigger enqueues both paths in storage_delete_queue)
  const { error } = await supabase
    .from('task_attachments')
    .delete()
    .eq('id', attachment.id);

  if (error) throw new Error(error.message);

  // 2. Immediately attempt storage removal (queue guarantees cleanup if this call fails)
  try {
    await storageProvider.remove([attachment.storage_path, attachment.thumb_path]);
  } catch (storageErr) {
    console.warn(
      'Immediate storage removal failed; queued for janitor:',
      storageErr,
    );
  }
}

export async function getAttachmentThumbUrl(
  attachment: TaskAttachment,
): Promise<string | null> {
  if (attachment.state !== 'ready') return null;
  return storageProvider.getSignedUrl(attachment.thumb_path);
}

export async function getAttachmentFullUrl(
  attachment: TaskAttachment,
): Promise<string | null> {
  if (attachment.state !== 'ready') return null;
  return storageProvider.getSignedUrl(attachment.storage_path);
}

export async function getAttachmentDownloadUrl(
  attachment: TaskAttachment,
): Promise<string | null> {
  if (attachment.state !== 'ready') return null;
  return storageProvider.getSignedUrl(attachment.storage_path, {
    downloadFilename: attachment.original_filename,
  });
}

export async function getAvatarSignedUrl(
  avatarPath: string | null,
): Promise<string | null> {
  if (!avatarPath) return null;
  return storageProvider.getSignedUrl(avatarPath);
}
