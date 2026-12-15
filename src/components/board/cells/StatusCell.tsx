import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { STATUS_CONFIG, STATUS_ORDER } from '@/lib/constants';
import type { TaskStatus } from '@/types/board';

interface StatusCellProps {
  status: TaskStatus;
  onChange: (status: TaskStatus) => void;
}

export function StatusCell({ status, onChange }: StatusCellProps) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.todo;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Status: ${cfg.label}`}
          style={{ backgroundColor: cfg.bg, color: cfg.text }}
          className="flex h-full w-full items-center justify-center px-2 text-xs font-medium transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/30 cursor-pointer"
        >
          <span className="truncate">{cfg.label}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-44 p-1.5 space-y-1">
        {STATUS_ORDER.map((s) => {
          const opt = STATUS_CONFIG[s];
          return (
            <DropdownMenuItem
              key={s}
              onSelect={() => onChange(s)}
              style={{ backgroundColor: opt.bg, color: opt.text }}
              className="justify-center rounded py-1.5 text-xs font-medium hover:opacity-90 focus:opacity-90"
            >
              {opt.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
