import { useEffect, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

interface NotesCellProps {
  notes: string;
  onChange: (notes: string) => void;
}

export function NotesCell({ notes, onChange }: NotesCellProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(notes);

  useEffect(() => {
    setDraft(notes);
  }, [notes]);

  const handleSave = () => {
    if (draft !== notes) {
      onChange(draft);
    }
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next && draft !== notes) {
          onChange(draft);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Edit notes"
          className="flex h-full w-full items-center px-2.5 text-left text-xs text-[#323338] hover:bg-[#ECEDF5]/60 focus:outline-none focus:ring-2 focus:ring-[#0073EA] cursor-pointer"
        >
          {notes ? (
            <span className="truncate">{notes}</span>
          ) : (
            <span className="text-[#C3C6D4]">Add notes...</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <label className="mb-1.5 block text-xs font-semibold text-[#323338]">
          Notes
        </label>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={4}
          placeholder="Add details, links, or context..."
          className="w-full rounded-md border border-[#D0D4E4] p-2 text-xs text-[#323338] focus:border-[#0073EA] focus:outline-none focus:ring-2 focus:ring-[#0073EA]/20"
        />
        <div className="mt-2 flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(notes);
              setOpen(false);
            }}
          >
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={handleSave}>
            Save
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
