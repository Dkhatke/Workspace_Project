import { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  EyeOff,
  Filter,
  Layers,
  Plus,
  Search,
  User,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { UserAvatar } from '@/components/ui/user-avatar';
import {
  HIDEABLE_COLUMNS,
  STATUS_CONFIG,
  STATUS_ORDER,
  type BoardColumnKey,
} from '@/lib/constants';
import type {
  DueDateFilterPreset,
  GroupByMode,
  TaskFilterState,
  TaskSortState,
  TaskStatus,
  WorkspaceMember,
} from '@/types/board';

interface BoardToolbarProps {
  filters: TaskFilterState;
  onFiltersChange: (next: TaskFilterState) => void;
  sort: TaskSortState;
  onSortChange: (next: TaskSortState) => void;
  hiddenColumns: BoardColumnKey[];
  onToggleColumn: (col: BoardColumnKey) => void;
  groupBy: GroupByMode;
  onGroupByChange: (mode: GroupByMode) => void;
  members: WorkspaceMember[];
  onNewTask: () => void;
}

const DUE_PRESETS: { value: DueDateFilterPreset; label: string }[] = [
  { value: 'all', label: 'Any due date' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'today', label: 'Due today' },
  { value: 'this_week', label: 'Due this week' },
  { value: 'no_date', label: 'No due date' },
  { value: 'custom', label: 'Custom range' },
];

const GROUP_BY_OPTIONS: { value: GroupByMode; label: string }[] = [
  { value: 'group', label: 'Group' },
  { value: 'status', label: 'Status' },
  { value: 'owner', label: 'Owner' },
  { value: 'due_date', label: 'Due date' },
];

export function BoardToolbar({
  filters,
  onFiltersChange,
  sort,
  onSortChange,
  hiddenColumns,
  onToggleColumn,
  groupBy,
  onGroupByChange,
  members,
  onNewTask,
}: BoardToolbarProps) {
  const [searchDraft, setSearchDraft] = useState(filters.search);

  useEffect(() => {
    setSearchDraft(filters.search);
  }, [filters.search]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchDraft !== filters.search) {
        onFiltersChange({ ...filters, search: searchDraft });
      }
    }, 250);
    return () => clearTimeout(t);
  }, [searchDraft, filters, onFiltersChange]);

  const toggleOwner = (ownerId: string) => {
    const exists = filters.ownerIds.includes(ownerId);
    const next = exists
      ? filters.ownerIds.filter((id) => id !== ownerId)
      : [...filters.ownerIds, ownerId];
    onFiltersChange({ ...filters, ownerIds: next });
  };

  const toggleStatus = (status: TaskStatus) => {
    const exists = filters.statuses.includes(status);
    const next = exists
      ? filters.statuses.filter((s) => s !== status)
      : [...filters.statuses, status];
    onFiltersChange({ ...filters, statuses: next });
  };

  const activeFilterCount =
    filters.statuses.length + (filters.duePreset !== 'all' ? 1 : 0);

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1">
      <Button
        type="button"
        onClick={onNewTask}
        className="shrink-0 bg-[#0073EA] text-white hover:bg-[#0060B9]"
        size="sm"
      >
        <Plus className="h-4 w-4" />
        New task
      </Button>

      {/* Search */}
      <div className="relative w-44 shrink-0 sm:w-56">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#676879]" />
        <input
          type="text"
          value={searchDraft}
          onChange={(e) => setSearchDraft(e.target.value)}
          placeholder="Search tasks"
          aria-label="Search tasks"
          className="h-8 w-full rounded-md border border-[#D0D4E4] bg-white pl-8 pr-7 text-xs text-[#323338] placeholder:text-[#676879] focus:border-[#0073EA] focus:outline-none focus:ring-2 focus:ring-[#0073EA]/20"
        />
        {searchDraft && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearchDraft('')}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-[#676879] hover:text-[#323338]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Person filter */}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={filters.ownerIds.length > 0 ? 'secondary' : 'ghost'}
            size="sm"
            className="shrink-0 text-xs"
          >
            <User className="h-3.5 w-3.5" />
            Person
            {filters.ownerIds.length > 0 && (
              <span className="rounded-full bg-[#0073EA] px-1.5 text-[10px] text-white">
                {filters.ownerIds.length}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-60 p-2">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-[#323338]">
              Filter by owner
            </span>
            {filters.ownerIds.length > 0 && (
              <button
                type="button"
                onClick={() => onFiltersChange({ ...filters, ownerIds: [] })}
                className="text-[11px] text-[#0073EA] hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="max-h-56 space-y-1 overflow-y-auto">
            <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[#ECEDF5]">
              <Checkbox
                checked={filters.ownerIds.includes('unassigned')}
                onCheckedChange={() => toggleOwner('unassigned')}
              />
              <span className="text-[#676879]">Unassigned</span>
            </label>
            {members.map((m) => (
              <label
                key={m.user_id}
                className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[#ECEDF5]"
              >
                <Checkbox
                  checked={filters.ownerIds.includes(m.user_id)}
                  onCheckedChange={() => toggleOwner(m.user_id)}
                />
                <UserAvatar
                  name={m.profile.display_name}
                  avatarPath={m.profile.avatar_path}
                  userId={m.user_id}
                  size="xs"
                />
                <span className="truncate">{m.profile.display_name}</span>
              </label>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      {/* Filter (Status + Due date) */}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={activeFilterCount > 0 ? 'secondary' : 'ghost'}
            size="sm"
            className="shrink-0 text-xs"
          >
            <Filter className="h-3.5 w-3.5" />
            Filter
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-[#0073EA] px-1.5 text-[10px] text-white">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-3 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#323338]">Filters</span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onFiltersChange({
                    ...filters,
                    statuses: [],
                    duePreset: 'all',
                    dueFrom: '',
                    dueTo: '',
                  })
                }
                className="text-[11px] text-[#0073EA] hover:underline"
              >
                Reset
              </button>
            )}
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[#676879]">
              Status
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {STATUS_ORDER.map((s) => {
                const cfg = STATUS_CONFIG[s];
                const checked = filters.statuses.includes(s);
                return (
                  <label
                    key={s}
                    className="flex cursor-pointer items-center gap-2 rounded border border-[#E6E9EF] px-2 py-1 text-xs hover:bg-[#F6F7FB]"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleStatus(s)}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: cfg.bg }}
                    />
                    <span className="truncate">{cfg.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[#676879]">
              Due date
            </div>
            <select
              value={filters.duePreset}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  duePreset: e.target.value as DueDateFilterPreset,
                })
              }
              className="h-8 w-full rounded border border-[#D0D4E4] bg-white px-2 text-xs text-[#323338] focus:border-[#0073EA] focus:outline-none"
            >
              {DUE_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>

            {filters.duePreset === 'custom' && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-[#676879]">From</label>
                  <input
                    type="date"
                    value={filters.dueFrom}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, dueFrom: e.target.value })
                    }
                    className="h-7 w-full rounded border border-[#D0D4E4] px-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#676879]">To</label>
                  <input
                    type="date"
                    value={filters.dueTo}
                    onChange={(e) =>
                      onFiltersChange({ ...filters, dueTo: e.target.value })
                    }
                    className="h-7 w-full rounded border border-[#D0D4E4] px-1.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </PopoverContent>
      </Popover>

      {/* Sort */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant={sort.field !== 'position' ? 'secondary' : 'ghost'}
            size="sm"
            className="shrink-0 text-xs"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            Sort
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-52">
          <DropdownMenuItem
            onSelect={() => onSortChange({ field: 'position', direction: 'asc' })}
          >
            Manual order {sort.field === 'position' ? '✓' : ''}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => onSortChange({ field: 'due_date', direction: 'asc' })}
          >
            Due date (earliest first){' '}
            {sort.field === 'due_date' && sort.direction === 'asc' ? '✓' : ''}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              onSortChange({ field: 'due_date', direction: 'desc' })
            }
          >
            Due date (latest first){' '}
            {sort.field === 'due_date' && sort.direction === 'desc' ? '✓' : ''}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              onSortChange({ field: 'updated_at', direction: 'desc' })
            }
          >
            Last updated (newest){' '}
            {sort.field === 'updated_at' && sort.direction === 'desc' ? '✓' : ''}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              onSortChange({ field: 'updated_at', direction: 'asc' })
            }
          >
            Last updated (oldest){' '}
            {sort.field === 'updated_at' && sort.direction === 'asc' ? '✓' : ''}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => onSortChange({ field: 'title', direction: 'asc' })}
          >
            Title (A → Z){' '}
            {sort.field === 'title' && sort.direction === 'asc' ? '✓' : ''}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => onSortChange({ field: 'title', direction: 'desc' })}
          >
            Title (Z → A){' '}
            {sort.field === 'title' && sort.direction === 'desc' ? '✓' : ''}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Hide columns */}
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={hiddenColumns.length > 0 ? 'secondary' : 'ghost'}
            size="sm"
            className="shrink-0 text-xs"
          >
            <EyeOff className="h-3.5 w-3.5" />
            Hide
            {hiddenColumns.length > 0 && (
              <span className="rounded-full bg-[#0073EA] px-1.5 text-[10px] text-white">
                {hiddenColumns.length}
              </span>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-52 p-2">
          <div className="mb-1.5 px-1 text-xs font-semibold text-[#323338]">
            Show / hide columns
          </div>
          <div className="space-y-1">
            {HIDEABLE_COLUMNS.map((col) => {
              const visible = !hiddenColumns.includes(col.key);
              return (
                <label
                  key={col.key}
                  className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[#ECEDF5]"
                >
                  <Checkbox
                    checked={visible}
                    onCheckedChange={() => onToggleColumn(col.key)}
                  />
                  <span>{col.label}</span>
                </label>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      {/* Group by */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant={groupBy !== 'group' ? 'secondary' : 'ghost'}
            size="sm"
            className="shrink-0 text-xs"
          >
            <Layers className="h-3.5 w-3.5" />
            Group by
            {groupBy !== 'group' && (
              <span className="text-[#0073EA]">
                : {GROUP_BY_OPTIONS.find((o) => o.value === groupBy)?.label}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44">
          {GROUP_BY_OPTIONS.map((opt) => (
            <DropdownMenuItem
              key={opt.value}
              onSelect={() => onGroupByChange(opt.value)}
            >
              {opt.label} {groupBy === opt.value ? '✓' : ''}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
