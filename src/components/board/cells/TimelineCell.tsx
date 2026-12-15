import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { DayPicker, type DateRange } from 'react-day-picker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { formatTimelineRange, getTimelineVariant } from '@/lib/dates';
import { cn } from '@/lib/utils';
import type { TaskStatus } from '@/types/board';

interface TimelineCellProps {
  timelineStart: string | null;
  timelineEnd: string | null;
  status: TaskStatus;
  onChange: (start: string | null, end: string | null) => void;
}

export function TimelineCell({
  timelineStart,
  timelineEnd,
  status,
  onChange,
}: TimelineCellProps) {
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState<DateRange | undefined>(() =>
    timelineStart
      ? {
          from: parseISO(timelineStart),
          to: timelineEnd ? parseISO(timelineEnd) : parseISO(timelineStart),
        }
      : undefined,
  );

  useEffect(() => {
    setRange(
      timelineStart
        ? {
            from: parseISO(timelineStart),
            to: timelineEnd ? parseISO(timelineEnd) : parseISO(timelineStart),
          }
        : undefined,
    );
  }, [timelineStart, timelineEnd]);

  const label = formatTimelineRange(timelineStart, timelineEnd);
  const variant = getTimelineVariant(timelineStart, timelineEnd, status);

  const pillClasses = {
    active: 'bg-[#579BFC] text-white',
    upcoming: 'bg-[#323338] text-white',
    ended_overdue: 'border border-[#DF2F4A]/60 bg-[#DF2F4A]/10 text-[#DF2F4A]',
    ended_done: 'bg-[#00C875]/15 text-[#037F4C]',
  }[variant];

  const handleApply = () => {
    if (!range?.from) {
      onChange(null, null);
    } else {
      const startStr = format(range.from, 'yyyy-MM-dd');
      const endStr = range.to ? format(range.to, 'yyyy-MM-dd') : startStr;
      onChange(startStr, endStr);
    }
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label ? `Timeline: ${label}` : 'Set timeline'}
          className="flex h-full w-full items-center justify-center px-2 hover:bg-[#ECEDF5]/60 focus:outline-none focus:ring-2 focus:ring-[#0073EA] cursor-pointer"
        >
          {label ? (
            <span
              className={cn(
                'inline-flex max-w-full items-center truncate rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                pillClasses,
              )}
            >
              {label}
            </span>
          ) : (
            <span className="inline-flex h-5 w-20 items-center justify-center rounded-full bg-[#F0F2F7] text-[10px] text-[#A5ACC4]">
              —
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="center" className="w-auto p-3">
        <DayPicker
          mode="range"
          selected={range}
          onSelect={setRange}
          numberOfMonths={1}
        />
        <div className="mt-2 flex items-center justify-between border-t border-[#E6E9EF] pt-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setRange(undefined);
              onChange(null, null);
              setOpen(false);
            }}
          >
            Clear
          </Button>
          <Button type="button" size="sm" onClick={handleApply}>
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
