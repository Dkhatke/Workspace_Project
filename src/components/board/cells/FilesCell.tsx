import { useState } from 'react';
import { Paperclip } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { AttachmentGallery } from '@/components/attachments/Gallery';
import type { TaskAttachment } from '@/types/board';

interface FilesCellProps {
  attachments: TaskAttachment[];
  onOpenDetails: () => void;
  onOpenLightbox: (attachment: TaskAttachment) => void;
}

export function FilesCell({
  attachments,
  onOpenDetails,
  onOpenLightbox,
}: FilesCellProps) {
  const [open, setOpen] = useState(false);
  const count = attachments.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Files (${count})`}
          className="flex h-full w-full items-center justify-center gap-1 px-2 text-xs text-[#676879] hover:bg-[#ECEDF5]/60 hover:text-[#323338] focus:outline-none focus:ring-2 focus:ring-[#0073EA] cursor-pointer"
        >
          <Paperclip className="h-3.5 w-3.5" />
          {count > 0 && <span className="font-medium">{count}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-72 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#323338]">
            Files ({count})
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-xs text-[#0073EA]"
            onClick={() => {
              setOpen(false);
              onOpenDetails();
            }}
          >
            Manage in panel
          </Button>
        </div>
        <AttachmentGallery
          attachments={attachments}
          onOpenLightbox={(att) => {
            setOpen(false);
            onOpenLightbox(att);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
