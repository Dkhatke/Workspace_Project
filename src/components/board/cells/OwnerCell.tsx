import { useState } from 'react';
import { UserRound } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserAvatar } from '@/components/ui/user-avatar';
import type { WorkspaceMember } from '@/types/board';

interface OwnerCellProps {
  ownerId: string | null;
  members: WorkspaceMember[];
  onChange: (ownerId: string | null) => void;
}

export function OwnerCell({ ownerId, members, onChange }: OwnerCellProps) {
  const [open, setOpen] = useState(false);
  const owner = members.find((m) => m.user_id === ownerId);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={
            owner ? `Owner: ${owner.profile.display_name}` : 'Assign owner'
          }
          className="flex h-full w-full items-center justify-center rounded px-1 hover:bg-[#ECEDF5]/60 focus:outline-none focus:ring-2 focus:ring-[#0073EA] cursor-pointer"
        >
          {owner ? (
            <UserAvatar
              name={owner.profile.display_name}
              avatarPath={owner.profile.avatar_path}
              userId={owner.user_id}
              size="sm"
            />
          ) : (
            <span
              title="Unassigned"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-[#C3C6D4] text-[#A5ACC4] hover:border-[#0073EA] hover:text-[#0073EA]"
            >
              <UserRound className="h-3.5 w-3.5" />
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-56">
        <DropdownMenuItem
          onSelect={() => onChange(null)}
          className="text-[#676879]"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-[#C3C6D4]">
            <UserRound className="h-3 w-3" />
          </span>
          <span>Unassigned</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {members.map((m) => (
          <DropdownMenuItem
            key={m.user_id}
            onSelect={() => onChange(m.user_id)}
          >
            <UserAvatar
              name={m.profile.display_name}
              avatarPath={m.profile.avatar_path}
              userId={m.user_id}
              size="xs"
            />
            <span className="truncate">{m.profile.display_name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
