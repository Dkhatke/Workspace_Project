import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PRIORITY_CONFIG, PRIORITY_ORDER } from '@/lib/constants';
import type { TaskPriority } from '@/types/board';

interface PriorityCellProps {
  priority: TaskPriority | null;
  onChange: (priority: TaskPriority | null) => void;
}

export function PriorityCell({ priority, onChange }: PriorityCellProps) {
  const cfg = priority ? PRIORITY_CONFIG[priority] : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={cfg ? `Priority: ${cfg.label}` : 'Set priority'}
          style={cfg ? { backgroundColor: cfg.bg, color: cfg.text } : undefined}
          className="flex h-full w-full items-center justify-center px-2 text-xs font-medium transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#0073EA] cursor-pointer"
        >
          {cfg ? (
            <span className="truncate">{cfg.label}</span>
          ) : (
            <span className="text-[#C3C6D4]">—</span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-36 p-1.5 space-y-1">
        {PRIORITY_ORDER.map((p) => {
          const opt = PRIORITY_CONFIG[p];
          return (
            <DropdownMenuItem
              key={p}
              onSelect={() => onChange(p)}
              style={{ backgroundColor: opt.bg, color: opt.text }}
              className="justify-center rounded py-1.5 text-xs font-medium hover:opacity-90 focus:opacity-90"
            >
              {opt.label}
            </DropdownMenuItem>
          );
        })}
        {priority && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => onChange(null)}
              className="justify-center text-xs text-[#676879]"
            >
              Clear priority
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
