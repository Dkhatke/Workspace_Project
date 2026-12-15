import { UserAvatar } from '@/components/ui/user-avatar';
import { formatFullTimestamp, formatRelativeTime } from '@/lib/dates';
import type { WorkspaceMember } from '@/types/board';

interface LastUpdatedCellProps {
  updatedAt: string;
  updatedBy: string | null;
  members: WorkspaceMember[];
}

export function LastUpdatedCell({
  updatedAt,
  updatedBy,
  members,
}: LastUpdatedCellProps) {
  const actor = members.find((m) => m.user_id === updatedBy);
  const actorName = actor?.profile.display_name ?? 'System';
  const rel = formatRelativeTime(updatedAt);
  const full = `${actorName} • ${formatFullTimestamp(updatedAt)}`;

  return (
    <div
      title={full}
      className="flex h-full w-full items-center gap-1.5 px-2 text-[11px] text-[#676879]"
    >
      <UserAvatar
        name={actorName}
        avatarPath={actor?.profile.avatar_path}
        userId={actor?.user_id ?? 'sys'}
        size="xs"
      />
      <span className="truncate">{rel}</span>
    </div>
  );
}
