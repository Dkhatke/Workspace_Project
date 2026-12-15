import { ArrowRightLeft, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { TaskGroup } from '@/types/board';

interface BulkActionsBarProps {
  selectedCount: number;
  groups: TaskGroup[];
  onMoveToGroup: (groupId: string) => void;
  onDeleteSelected: () => void;
  onClearSelection: () => void;
}

export function BulkActionsBar({
  selectedCount,
  groups,
  onMoveToGroup,
  onDeleteSelected,
  onClearSelection,
}: BulkActionsBarProps) {
  if (selectedCount === 0) return null;

  return (
    <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-[#D0D4E4] bg-[#323338] px-4 py-2.5 text-white shadow-lg">
      <span className="text-xs font-medium">
        {selectedCount} {selectedCount === 1 ? 'task' : 'tasks'} selected
      </span>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="h-7 text-xs"
          >
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Move to
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" className="w-44">
          {groups.map((g) => (
            <DropdownMenuItem
              key={g.id}
              onSelect={() => onMoveToGroup(g.id)}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: g.color }}
              />
              <span className="truncate">{g.name}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        type="button"
        size="sm"
        variant="destructive"
        className="h-7 text-xs"
        onClick={onDeleteSelected}
      >
        <Trash2 className="h-3.5 w-3.5" />
        Delete
      </Button>

      <button
        type="button"
        onClick={onClearSelection}
        aria-label="Clear selection"
        className="rounded p-1 text-white/70 hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
