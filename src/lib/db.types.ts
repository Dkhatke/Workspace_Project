export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type TaskStatus = 'todo' | 'working' | 'done' | 'stuck';
export type TaskPriority = 'low' | 'medium' | 'high';
export type AttachmentState = 'pending' | 'ready' | 'expired';
export type WorkspaceRole = 'admin' | 'member';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          email: string | null;
          avatar_path: string | null;
          must_change_password: boolean;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          email?: string | null;
          avatar_path?: string | null;
          must_change_password?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          email?: string | null;
          avatar_path?: string | null;
          must_change_password?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      workspaces: {
        Row: {
          id: string;
          name: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          created_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      workspace_members: {
        Row: {
          workspace_id: string;
          user_id: string;
          role: WorkspaceRole;
          joined_at: string;
        };
        Insert: {
          workspace_id: string;
          user_id: string;
          role: WorkspaceRole;
          joined_at?: string;
        };
        Update: {
          workspace_id?: string;
          user_id?: string;
          role?: WorkspaceRole;
          joined_at?: string;
        };
        Relationships: [];
      };
      workspace_settings: {
        Row: {
          workspace_id: string;
          retention_days: number;
          storage_quota_bytes: number;
          chat_link: string | null;
          board_name: string;
          discord_notifications_enabled: boolean;
        };
        Insert: {
          workspace_id: string;
          retention_days?: number;
          storage_quota_bytes?: number;
          chat_link?: string | null;
          board_name?: string;
          discord_notifications_enabled?: boolean;
        };
        Update: {
          workspace_id?: string;
          retention_days?: number;
          storage_quota_bytes?: number;
          chat_link?: string | null;
          board_name?: string;
          discord_notifications_enabled?: boolean;
        };
        Relationships: [];
      };
      task_groups: {
        Row: {
          id: string;
          workspace_id: string;
          name: string;
          color: string;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          workspace_id: string;
          name: string;
          color?: string;
          position?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          workspace_id?: string;
          name?: string;
          color?: string;
          position?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      tasks: {
        Row: {
          id: string;
          workspace_id: string;
          group_id: string;
          title: string;
          owner_id: string | null;
          status: TaskStatus;
          priority: TaskPriority | null;
          due_date: string | null;
          notes: string;
          timeline_start: string | null;
          timeline_end: string | null;
          position: number;
          created_at: string;
          created_by: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          id?: string;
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
          created_at?: string;
          created_by?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          id?: string;
          workspace_id?: string;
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
          created_at?: string;
          created_by?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      task_attachments: {
        Row: {
          id: string;
          task_id: string;
          workspace_id: string;
          uploaded_by: string | null;
          original_filename: string;
          storage_path: string;
          thumb_path: string;
          mime_type: 'image/jpeg' | 'image/png';
          file_size: number;
          state: AttachmentState;
          uploaded_at: string;
          expires_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          task_id: string;
          workspace_id: string;
          uploaded_by?: string | null;
          original_filename: string;
          storage_path: string;
          thumb_path: string;
          mime_type: 'image/jpeg' | 'image/png';
          file_size: number;
          state?: AttachmentState;
          uploaded_at?: string;
          expires_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          task_id?: string;
          workspace_id?: string;
          uploaded_by?: string | null;
          original_filename?: string;
          storage_path?: string;
          thumb_path?: string;
          mime_type?: 'image/jpeg' | 'image/png';
          file_size?: number;
          state?: AttachmentState;
          uploaded_at?: string;
          expires_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [];
      };
      storage_delete_queue: {
        Row: {
          id: number;
          path: string;
          enqueued_at: string;
          attempts: number;
        };
        Insert: {
          id?: number;
          path: string;
          enqueued_at?: string;
          attempts?: number;
        };
        Update: {
          id?: number;
          path?: string;
          enqueued_at?: string;
          attempts?: number;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      ping: {
        Args: Record<string, never>;
        Returns: string;
      };
      is_workspace_member: {
        Args: { ws: string };
        Returns: boolean;
      };
      is_workspace_admin: {
        Args: { ws: string };
        Returns: boolean;
      };
    };
    Enums: {
      task_status: TaskStatus;
      task_priority: TaskPriority;
      attachment_state: AttachmentState;
    };
    CompositeTypes: Record<string, never>;
  };
}
