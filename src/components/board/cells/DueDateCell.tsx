import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { DayPicker } from 'react-day-picker';
import { AlertCircle, Calendar as CalendarIcon, CheckCircle2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { formatDueDate, isTaskOverdue } from '@/lib/dates';
import type { TaskStatus } from '@/types/board';
import 'react-day-picker/style.css';

interface DueDateCellProps {
  dueDate: string | null;
  status: TaskStatus;
  onChange: (dueDate: string | null) => void;
}

export function DueDateCell({ dueDate, status, onChange }: DueDateCellProps) {
  const [open, setOpen] = useState(false);
  const overdue = isTaskOverdue(dueDate, status);
  const isDone = Boolean(dueDate && status === 'done');
  const selectedDate = dueDate ? parseISO(dueDate) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={dueDate ? `Due date: ${dueDate}` : 'Set due date'}
          className="flex h-full w-full items-center justify-center gap-1.5 px-2 text-xs hover:bg-[#ECEDF5]/60 focus:outline-none focus:ring-2 focus:ring-[#0073EA] cursor-pointer"
        >
          {!dueDate ? (
            <span className="text-[#C3C6D4] hover:text-[#676879]">
              <CalendarIcon className="h-3.5 w-3.5" />
            </span>
          ) : overdue ? (
            <span
              data-testid="due-date-overdue"
              className="inline-flex items-center gap-1 font-medium text-[#DF2F4A]"
            >
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#DF2F4A]" />
              <span>{formatDueDate(dueDate)}</span>
            </span>
          ) : isDone ? (
            <span className="inline-flex items-center gap-1 text-[#676879]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#00C875]" />
              <span className="line-through">{formatDueDate(dueDate)}</span>
            </span>
          ) : (
            <span className="text-[#323338]">{formatDueDate(dueDate)}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-auto p-3">
        <DayPicker
          mode="single"
          selected={selectedDate}
          onSelect={(date) => {
            onChange(date ? format(date, 'yyyy-MM-dd') : null);
            setOpen(false);
          }}
        />
        {dueDate && (
          <div className="mt-2 flex justify-end border-t border-[#E6E9EF] pt-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              Clear date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
