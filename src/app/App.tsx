import { useState } from 'react';
import { Menu } from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import {
  useAttachmentsQuery,
  useGroupsQuery,
  useMembersQuery,
  useStorageUsageQuery,
  useTasksQuery,
  useWorkspaceRealtime,
} from '@/features/board/useBoardData';
import { Sidebar, type ActiveNavPage } from '@/components/layout/Sidebar';
import { LoginPage } from '@/components/auth/LoginPage';
import { ForcePasswordChangePage } from '@/components/auth/ForcePasswordChangePage';
import { WorkspaceHome } from '@/components/board/WorkspaceHome';
import { BoardPage } from '@/components/board/BoardPage';
import { MembersPage } from '@/components/members/MembersPage';
import { WorkspaceSettingsPage } from '@/components/members/WorkspaceSettingsPage';
import { ProfileDialog } from '@/components/members/ProfileDialog';
import { ChangePasswordDialog } from '@/components/members/ChangePasswordDialog';
import { Button } from '@/components/ui/button';
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  type TaskFilterState,
  type TaskSortState,
} from '@/types/board';

function WorkspaceShell() {
  const {
    user,
    profile,
    workspaceContext,
    refreshProfile,
    refreshWorkspace,
    signOut,
  } = useAuth();

  const workspace = workspaceContext!.workspace;
  const settings = workspaceContext!.settings;
  const myRole = workspaceContext!.myRole;

  const [activePage, setActivePage] = useState<ActiveNavPage>('board');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const [filters, setFilters] = useState<TaskFilterState>(DEFAULT_FILTERS);
  const [sort, setSort] = useState<TaskSortState>(DEFAULT_SORT);

  useWorkspaceRealtime(workspace.id);

  const groupsQuery = useGroupsQuery(workspace.id);
  const tasksQuery = useTasksQuery(workspace.id, filters, sort);
  const attachmentsQuery = useAttachmentsQuery(workspace.id);
  const membersQuery = useMembersQuery(workspace.id);
  const storageQuery = useStorageUsageQuery(workspace.id);

  const loading =
    groupsQuery.isLoading ||
    tasksQuery.isLoading ||
    membersQuery.isLoading;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F6F7FB]">
      <Sidebar
        workspaceName={workspace.name}
        boardName={settings.board_name}
        chatLink={settings.chat_link}
        profile={profile!}
        myRole={myRole}
        activePage={activePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onSelectPage={setActivePage}
        onOpenProfile={() => setProfileOpen(true)}
        onOpenChangePassword={() => setPasswordOpen(true)}
        onSignOut={signOut}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile top bar */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#E6E9EF] bg-white px-4 md:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation"
            className="rounded p-1.5 text-[#323338] hover:bg-[#ECEDF5]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="truncate text-sm font-semibold text-[#323338]">
            {settings.board_name}
          </span>
          <div className="w-8" />
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          {activePage === 'home' && (
            <WorkspaceHome
              workspace={workspace}
              settings={settings}
              tasks={tasksQuery.data ?? []}
              usedBytes={storageQuery.data ?? 0}
              onGoToBoard={() => setActivePage('board')}
            />
          )}

          {activePage === 'board' && (
            <BoardPage
              workspaceId={workspace.id}
              settings={settings}
              myRole={myRole}
              groups={groupsQuery.data ?? []}
              tasks={tasksQuery.data ?? []}
              attachments={attachmentsQuery.data ?? []}
              members={membersQuery.data ?? []}
              usedBytes={storageQuery.data ?? 0}
              loading={loading}
              filters={filters}
              sort={sort}
              onFiltersChange={setFilters}
              onSortChange={setSort}
              onSettingsUpdated={refreshWorkspace}
            />
          )}

          {activePage === 'members' && myRole === 'admin' && (
            <MembersPage
              workspaceId={workspace.id}
              currentUserId={user!.id}
              members={membersQuery.data ?? []}
            />
          )}

          {activePage === 'settings' && myRole === 'admin' && (
            <WorkspaceSettingsPage
              workspace={workspace}
              settings={settings}
              usedBytes={storageQuery.data ?? 0}
              onUpdated={refreshWorkspace}
            />
          )}
        </main>
      </div>

      <ProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        profile={profile!}
        workspaceId={workspace.id}
        onUpdated={refreshProfile}
      />

      <ChangePasswordDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
        userId={user!.id}
      />
    </div>
  );
}

export function App() {
  const {
    session,
    user,
    profile,
    workspaceContext,
    loading,
    error,
    refreshProfile,
    signOut,
  } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7FB] text-sm text-[#676879]">
        Loading workspace...
      </div>
    );
  }

  if (!session || !user) {
    return <LoginPage />;
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7FB] p-6">
        <div className="max-w-md rounded-lg border border-[#E6E9EF] bg-white p-6 text-center">
          <h1 className="text-base font-semibold text-[#323338]">
            Unable to load workspace
          </h1>
          <p className="mt-2 text-xs text-[#676879]">{error}</p>
          <Button className="mt-4" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7FB] text-sm text-[#676879]">
        Initializing your profile...
      </div>
    );
  }

  if (profile.must_change_password) {
    return (
      <ForcePasswordChangePage
        userId={user.id}
        email={profile.email}
        onComplete={refreshProfile}
        onSignOut={signOut}
      />
    );
  }

  if (!workspaceContext) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7FB] p-6">
        <div className="max-w-md rounded-lg border border-[#E6E9EF] bg-white p-6 text-center">
          <h1 className="text-base font-semibold text-[#323338]">
            No workspace membership
          </h1>
          <p className="mt-2 text-xs text-[#676879]">
            Your account is not assigned to any workspace. Ask a workspace admin
            to add you.
          </p>
          <Button className="mt-4" variant="outline" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  return <WorkspaceShell />;
}
