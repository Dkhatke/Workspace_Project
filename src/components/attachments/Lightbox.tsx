import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight, Download, Trash2, X } from 'lucide-react';
import {
  getAttachmentDownloadUrl,
  getAttachmentFullUrl,
} from '@/lib/api';
import { formatFullTimestamp } from '@/lib/dates';
import { formatBytes } from '@/lib/image';
import { Button } from '@/components/ui/button';
import type { TaskAttachment, WorkspaceMember } from '@/types/board';

interface LightboxProps {
  attachments: TaskAttachment[];
  activeAttachment: TaskAttachment | null;
  members: WorkspaceMember[];
  onClose: () => void;
  onSelect: (att: TaskAttachment) => void;
  onDelete: (att: TaskAttachment) => void;
}

export function AttachmentLightbox({
  attachments,
  activeAttachment,
  members,
  onClose,
  onSelect,
  onDelete,
}: LightboxProps) {
  const readyList = attachments.filter((a) => a.state === 'ready');
  const [fullUrl, setFullUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const currentIndex = activeAttachment
    ? readyList.findIndex((a) => a.id === activeAttachment.id)
    : -1;

  useEffect(() => {
    let active = true;
    if (!activeAttachment || activeAttachment.state !== 'ready') {
      setFullUrl(null);
      setDownloadUrl(null);
      return;
    }

    setLoading(true);
    Promise.all([
      getAttachmentFullUrl(activeAttachment),
      getAttachmentDownloadUrl(activeAttachment),
    ])
      .then(([full, dl]) => {
        if (active) {
          setFullUrl(full);
          setDownloadUrl(dl);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeAttachment]);

  useEffect(() => {
    if (!activeAttachment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && currentIndex > 0) {
        onSelect(readyList[currentIndex - 1]);
      }
      if (e.key === 'ArrowRight' && currentIndex >= 0 && currentIndex < readyList.length - 1) {
        onSelect(readyList[currentIndex + 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeAttachment, currentIndex, onClose, onSelect, readyList]);

  if (!activeAttachment) return null;

  const uploader = members.find(
    (m) => m.user_id === activeAttachment.uploaded_by,
  );
  const uploaderName = uploader?.profile.display_name ?? 'Workspace Member';
  const expiresLabel = (() => {
    try {
      return format(parseISO(activeAttachment.expires_at), 'MMM d, yyyy');
    } catch {
      return activeAttachment.expires_at;
    }
  })();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Attachment preview"
      className="fixed inset-0 z-[60] flex flex-col bg-black/85 text-white"
    >
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">
            {activeAttachment.original_filename}
          </div>
          <div className="text-xs text-white/70">
            {formatBytes(activeAttachment.file_size)} • Uploaded by {uploaderName}{' '}
            on {formatFullTimestamp(activeAttachment.uploaded_at)} • Expires on{' '}
            {expiresLabel}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {downloadUrl && (
            <a
              href={downloadUrl}
              download={activeAttachment.original_filename}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-white/15 px-3 text-xs font-medium text-white hover:bg-white/25"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
          )}
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => onDelete(activeAttachment)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
          <button
            type="button"
            aria-label="Close lightbox"
            onClick={onClose}
            className="rounded p-1.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Image stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
        {currentIndex > 0 && (
          <button
            type="button"
            aria-label="Previous image"
            onClick={() => onSelect(readyList[currentIndex - 1])}
            className="absolute left-4 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-black/80"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {loading ? (
          <div className="text-sm text-white/70">Loading image...</div>
        ) : fullUrl ? (
          <img
            src={fullUrl}
            alt={activeAttachment.original_filename}
            className="max-h-full max-w-full rounded object-contain"
          />
        ) : (
          <div className="text-sm text-white/70">Unable to load image.</div>
        )}

        {currentIndex >= 0 && currentIndex < readyList.length - 1 && (
          <button
            type="button"
            aria-label="Next image"
            onClick={() => onSelect(readyList[currentIndex + 1])}
            className="absolute right-4 z-10 rounded-full bg-black/50 p-2 text-white hover:bg-black/80"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>
  );
}
