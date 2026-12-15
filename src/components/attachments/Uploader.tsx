import { useRef, type ChangeEvent } from 'react';
import { AlertTriangle, RotateCcw, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { UploadQueueItem } from '@/features/attachments/useAttachmentUpload';
import { cn } from '@/lib/utils';

interface AttachmentUploaderProps {
  items: UploadQueueItem[];
  disabled?: boolean;
  quotaRatio: number;
  onSelectFiles: (files: File[]) => void;
  onRetry: (localId: string) => void;
  compact?: boolean;
}

export function AttachmentUploader({
  items,
  disabled = false,
  quotaRatio,
  onSelectFiles,
  onRetry,
  compact = false,
}: AttachmentUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const blockedByQuota = quotaRatio >= 0.95;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      onSelectFiles(Array.from(fileList));
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-2.5">
      {quotaRatio >= 0.8 && !blockedByQuota && (
        <div className="flex items-center gap-2 rounded-md border border-[#FDAB3D] bg-[#FDAB3D]/10 px-3 py-2 text-xs text-[#8C5300]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#FDAB3D]" />
          <span>
            Workspace storage is at {Math.round(quotaRatio * 100)}% capacity.
          </span>
        </div>
      )}

      {blockedByQuota && (
        <div className="flex items-center gap-2 rounded-md border border-[#DF2F4A] bg-[#DF2F4A]/10 px-3 py-2 text-xs text-[#A61B31]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#DF2F4A]" />
          <span>
            Uploads paused: workspace storage reached 95% capacity. Delete old
            attachments to free space.
          </span>
        </div>
      )}

      <div
        className={cn(
          'flex flex-col items-center justify-center rounded-md border border-dashed border-[#C3C6D4] bg-[#F9FAFC] text-center transition-colors',
          compact ? 'px-3 py-3' : 'px-4 py-5',
          disabled || blockedByQuota
            ? 'opacity-60 cursor-not-allowed'
            : 'hover:border-[#0073EA] hover:bg-[#F2F7FF]',
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          multiple
          className="hidden"
          disabled={disabled || blockedByQuota}
          onChange={handleFileChange}
        />
        <UploadCloud className="h-5 w-5 text-[#676879]" />
        <p className="mt-1 text-xs font-medium text-[#323338]">
          Drop JPG or PNG images, or{' '}
          <button
            type="button"
            disabled={disabled || blockedByQuota}
            onClick={() => inputRef.current?.click()}
            className="text-[#0073EA] underline hover:text-[#0060B9] disabled:pointer-events-none"
          >
            browse files
          </button>
        </p>
        <p className="mt-0.5 text-[11px] text-[#676879]">
          Max 10 MB raw. Images are automatically optimized (max 1600 px) to
          save storage.
        </p>
      </div>

      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li
              key={item.localId}
              className="rounded-md border border-[#E6E9EF] bg-white px-3 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-[#323338]">
                  {item.file.name}
                </span>
                {item.status === 'error' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => onRetry(item.localId)}
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry
                  </Button>
                ) : (
                  <span className="shrink-0 text-[11px] text-[#676879]">
                    {item.status === 'done'
                      ? 'Uploaded'
                      : `${item.progress}%`}
                  </span>
                )}
              </div>

              {item.status !== 'done' && item.status !== 'error' && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEDF5]">
                  <div
                    className="h-full bg-[#0073EA] transition-all"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              )}

              {item.error && (
                <p className="mt-1 text-[11px] text-[#DF2F4A]">{item.error}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
