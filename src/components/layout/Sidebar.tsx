import {
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  Home,
  Kanban,
  KeyRound,
  LogOut,
  MessageSquare,
  Settings,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserAvatar } from '@/components/ui/user-avatar';
import type { Profile, WorkspaceRole } from '@/types/board';

export type ActiveNavPage = 'home' | 'board' | 'members' | 'settings';

interface SidebarProps {
  workspaceName: string;
  boardName: string;
  chatLink: string | null;
  profile: Profile;
  myRole: WorkspaceRole;
  activePage: ActiveNavPage;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onSelectPage: (page: ActiveNavPage) => void;
  onOpenProfile: () => void;
  onOpenChangePassword: () => void;
  onSignOut: () => void;
}

function BrandLogo() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-6 w-6 shrink-0"
      aria-hidden="true"
    >
      <rect x="2" y="3" width="6" height="18" rx="3" fill="#0073EA" />
      <rect x="10" y="7" width="6" height="14" rx="3" fill="#FDAB3D" />
      <circle cx="20" cy="18" r="3" fill="#00C875" />
    </svg>
  );
}

export function Sidebar({
  workspaceName,
  boardName,
  chatLink,
  profile,
  myRole,
  activePage,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
  onSelectPage,
  onOpenProfile,
  onOpenChangePassword,
  onSignOut,
}: SidebarProps) {
  const navItemClass = (isActive: boolean) =>
    `flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
      isActive
        ? 'bg-[#CCE5FF] text-[#0073EA]'
        : 'text-[#323338] hover:bg-[#ECEDF5]'
    }`;

  const content = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-[#E6E9EF]">
      <div>
        {/* Workspace Header */}
        <div className="flex h-14 items-center justify-between border-b border-[#E6E9EF] px-3">
          <div className="flex min-w-0 items-center gap-2">
            <BrandLogo />
            {!collapsed && (
              <span className="truncate text-sm font-bold text-[#323338]">
                {workspaceName}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden md:inline-flex rounded p-1 text-[#676879] hover:bg-[#ECEDF5] hover:text-[#323338] cursor-pointer"
          >
            {collapsed ? (
              <ChevronsRight className="h-4 w-4" />
            ) : (
              <ChevronsLeft className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="inline-flex md:hidden rounded p-1 text-[#676879] hover:bg-[#ECEDF5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Nav Links */}
        <nav className="space-y-1 p-2.5" aria-label="Workspace navigation">
          <button
            type="button"
            onClick={() => {
              onSelectPage('home');
              onCloseMobile();
            }}
            className={navItemClass(activePage === 'home')}
            title="Workspace home"
          >
            <Home className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">Workspace home</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectPage('board');
              onCloseMobile();
            }}
            className={navItemClass(activePage === 'board')}
            title={boardName}
          >
            <Kanban className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">{boardName}</span>}
          </button>

          {myRole === 'admin' && (
            <>
              <div className="my-2 border-t border-[#E6E9EF]" />
              <button
                type="button"
                onClick={() => {
                  onSelectPage('members');
                  onCloseMobile();
                }}
                className={navItemClass(activePage === 'members')}
                title="Members"
              >
                <Users className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Members</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectPage('settings');
                  onCloseMobile();
                }}
                className={navItemClass(activePage === 'settings')}
                title="Workspace settings"
              >
                <Settings className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">Settings</span>}
              </button>
            </>
          )}

          {chatLink && (
            <>
              <div className="my-2 border-t border-[#E6E9EF]" />
              <a
                href={chatLink}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-[#323338] hover:bg-[#ECEDF5]"
                title="Team chat"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <MessageSquare className="h-4 w-4 shrink-0 text-[#0073EA]" />
                  {!collapsed && <span className="truncate">Team chat</span>}
                </span>
                {!collapsed && (
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#676879]" />
                )}
              </a>
            </>
          )}
        </nav>
      </div>

      {/* User Menu at bottom */}
      <div className="border-t border-[#E6E9EF] p-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="User menu"
              className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-[#ECEDF5] focus:outline-none focus:ring-2 focus:ring-[#0073EA] cursor-pointer"
            >
              <UserAvatar
                name={profile.display_name}
                avatarPath={profile.avatar_path}
                userId={profile.id}
                size="sm"
              />
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-semibold text-[#323338]">
                    {profile.display_name}
                  </div>
                  <div className="truncate text-[11px] text-[#676879]">
                    {myRole === 'admin' ? 'Admin' : 'Member'}
                  </div>
                </div>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-52">
            <DropdownMenuItem onSelect={onOpenProfile}>
              <User className="h-4 w-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onOpenChangePassword}>
              <KeyRound className="h-4 w-4" />
              Change password
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onSignOut}
              className="text-[#DF2F4A] focus:text-[#DF2F4A]"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-150 ${
          collapsed ? 'w-[62px]' : 'w-[240px]'
        }`}
      >
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64">{content}</aside>
        </div>
      )}
    </>
  );
}
