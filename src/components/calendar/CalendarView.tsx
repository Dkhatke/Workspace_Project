import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { STATUS_CONFIG } from '@/lib/constants';
import { isTaskOverdue, todayIsoDate } from '@/lib/dates';
import type { Task } from '@/types/board';

interface CalendarViewProps {
  tasks: Task[];
  onSelectTask: (task: Task) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function CalendarView({ tasks, onSelectTask }: CalendarViewProps) {
  const [cursor, setCursor] = useState(() => new Date());
  const today = todayIsoDate();

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursor]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (!task.due_date) continue;
      const list = map.get(task.due_date) ?? [];
      list.push(task);
      map.set(task.due_date, list);
    }
    return map;
  }, [tasks]);

  return (
    <div className="rounded-lg border border-[#E6E9EF] bg-white">
      <div className="flex items-center justify-between border-b border-[#E6E9EF] px-4 py-3">
        <h2 className="text-base font-semibold text-[#323338]">
          {format(cursor, 'MMMM yyyy')}
        </h2>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setCursor(new Date())}
          >
            Today
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Previous month"
            onClick={() => setCursor((d) => subMonths(d, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="outline"
            aria-label="Next month"
            onClick={() => setCursor((d) => addMonths(d, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-b border-[#E6E9EF] bg-[#FAFBFC]">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="border-r border-[#E6E9EF] px-2 py-2 text-center text-xs font-medium text-[#676879] last:border-r-0"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((day) => {
          const iso = format(day, 'yyyy-MM-dd');
          const inMonth = isSameMonth(day, cursor);
          const isToday = iso === today;
          const dayTasks = tasksByDate.get(iso) ?? [];

          return (
            <div
              key={iso}
              className={`min-h-[104px] border-b border-r border-[#E6E9EF] p-1.5 last:border-r-0 ${
                inMonth ? 'bg-white' : 'bg-[#F9FAFC] text-[#A5ACC4]'
              }`}
            >
              <div className="mb-1 flex justify-end">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                    isToday
                      ? 'bg-[#0073EA] text-white'
                      : inMonth
                        ? 'text-[#323338]'
                        : 'text-[#A5ACC4]'
                  }`}
                >
                  {format(day, 'd')}
                </span>
              </div>
              <div className="space-y-1">
                {dayTasks.map((t) => {
                  const cfg = STATUS_CONFIG[t.status];
                  const overdue = isTaskOverdue(t.due_date, t.status);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectTask(t)}
                      className={`flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] hover:opacity-90 cursor-pointer ${
                        overdue
                          ? 'border border-[#DF2F4A]/50 bg-[#DF2F4A]/10 text-[#A61B31]'
                          : 'bg-[#F0F2F7] text-[#323338]'
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: cfg.bg }}
                      />
                      <span className="truncate font-medium">{t.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
