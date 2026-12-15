import { useEffect, useState } from 'react';
import { Clock, Trash2 } from 'lucide-react';
import { getAttachmentThumbUrl } from '@/lib/api';
import { formatBytes } from '@/lib/image';
import type { TaskAttachment } from '@/types/board';

interface ThumbnailCardProps {
  attachment: TaskAttachment;
  onOpen: () => void;
  onDelete?: () => void;
}

function ThumbnailCard({ attachment, onOpen, onDelete }: ThumbnailCardProps) {
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  const isExpired = attachment.state === 'expired';

  useEffect(() => {
    let active = true;
    if (attachment.state !== 'ready') {
      setThumbUrl(null);
      return;
    }
    getAttachmentThumbUrl(attachment)
      .then((url) => {
        if (active) setThumbUrl(url);
      })
      .catch(() => {
        if (active) setThumbUrl(null);
      });
    return () => {
      active = false;
    };
  }, [attachment]);

  if (isExpired) {
    return (
      <div
        data-testid="expired-attachment-placeholder"
        className="flex aspect-square flex-col items-center justify-center rounded-md border border-[#E6E9EF] bg-[#F6F7FB] p-2 text-center"
        title={`${attachment.original_filename} expired`}
      >
        <Clock className="h-5 w-5 text-[#A5ACC4]" />
        <span className="mt-1 text-[11px] font-medium text-[#676879]">
          Image expired
        </span>
        <span className="mt-0.5 max-w-full truncate text-[10px] text-[#A5ACC4]">
          {attachment.original_filename}
        </span>
      </div>
    );
  }

  return (
    <div className="group relative aspect-square overflow-hidden rounded-md border border-[#E6E9EF] bg-[#F6F7FB]">
      <button
        type="button"
        onClick={onOpen}
        className="h-full w-full cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#0073EA]"
        aria-label={`Preview ${attachment.original_filename}`}
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={attachment.original_filename}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[11px] text-[#676879]">
            Loading...
          </div>
        )}
      </button>

      {onDelete && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={`Delete ${attachment.original_filename}`}
          className="absolute right-1.5 top-1.5 rounded bg-black/60 p-1 text-white opacity-0 transition-opacity hover:bg-[#DF2F4A] group-hover:opacity-100 focus:opacity-100"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2 py-1 text-[10px] text-white opacity-0 transition-opacity group-hover:opacity-100">
        <div className="truncate">{attachment.original_filename}</div>
        <div>{formatBytes(attachment.file_size)}</div>
      </div>
    </div>
  );
}

interface AttachmentGalleryProps {
  attachments: TaskAttachment[];
  onOpenLightbox: (attachment: TaskAttachment) => void;
  onDeleteAttachment?: (attachment: TaskAttachment) => void;
}

export function AttachmentGallery({
  attachments,
  onOpenLightbox,
  onDeleteAttachment,
}: AttachmentGalleryProps) {
  if (attachments.length === 0) {
    return (
      <p className="text-xs text-[#676879]">No files attached to this task.</p>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
      {attachments.map((att) => (
        <ThumbnailCard
          key={att.id}
          attachment={att}
          onOpen={() => {
            if (att.state === 'ready') onOpenLightbox(att);
          }}
          onDelete={
            onDeleteAttachment ? () => onDeleteAttachment(att) : undefined
          }
        />
      ))}
    </div>
  );
}
