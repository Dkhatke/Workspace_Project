import type { Database } from '@/lib/db.types';

export type TaskStatus = Database['public']['Enums']['task_status'];
export type TaskPriority = Database['public']['Enums']['task_priority'];
export type AttachmentState = Database['public']['Enums']['attachment_state'];
export type WorkspaceRole = 'admin' | 'member';

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Workspace = Database['public']['Tables']['workspaces']['Row'];
export type WorkspaceMemberRow = Database['public']['Tables']['workspace_members']['Row'];
export type WorkspaceSettings = Database['public']['Tables']['workspace_settings']['Row'];
export type TaskGroup = Database['public']['Tables']['task_groups']['Row'];
export type Task = Database['public']['Tables']['tasks']['Row'];
export type TaskAttachment = Database['public']['Tables']['task_attachments']['Row'];

export interface WorkspaceMember {
  workspace_id: string;
  user_id: string;
  role: WorkspaceRole;
  joined_at: string;
  profile: Profile;
}

export interface WorkspaceContextData {
  workspace: Workspace;
  settings: WorkspaceSettings;
  myRole: WorkspaceRole;
}

export type DueDateFilterPreset =
  | 'all'
  | 'overdue'
  | 'today'
  | 'this_week'
  | 'no_date'
  | 'custom';

export interface TaskFilterState {
  search: string;
  ownerIds: string[]; // may include 'unassigned'
  statuses: TaskStatus[];
  duePreset: DueDateFilterPreset;
  dueFrom: string;
  dueTo: string;
}

export const DEFAULT_FILTERS: TaskFilterState = {
  search: '',
  ownerIds: [],
  statuses: [],
  duePreset: 'all',
  dueFrom: '',
  dueTo: '',
};

export type TaskSortField = 'position' | 'due_date' | 'updated_at' | 'title';
export type SortDirection = 'asc' | 'desc';

export interface TaskSortState {
  field: TaskSortField;
  direction: SortDirection;
}

export const DEFAULT_SORT: TaskSortState = {
  field: 'position',
  direction: 'asc',
};

export type GroupByMode = 'group' | 'status' | 'owner' | 'due_date';

export interface CreateTaskInput {
  workspace_id: string;
  group_id: string;
  title: string;
  owner_id?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority | null;
  due_date?: string | null;
  notes?: string;
  timeline_start?: string | null;
  timeline_end?: string | null;
  position?: number;
}

export interface UpdateTaskInput {
  group_id?: string;
  title?: string;
  owner_id?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority | null;
  due_date?: string | null;
  notes?: string;
  timeline_start?: string | null;
  timeline_end?: string | null;
  position?: number;
}
