import { useState } from 'react';
import { toast } from 'sonner';
import { HardDrive } from 'lucide-react';
import { updateWorkspaceName, updateWorkspaceSettings } from '@/lib/api';
import { formatBytes } from '@/lib/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Workspace, WorkspaceSettings } from '@/types/board';

interface WorkspaceSettingsPageProps {
  workspace: Workspace;
  settings: WorkspaceSettings;
  usedBytes: number;
  onUpdated: () => Promise<void>;
}

export function WorkspaceSettingsPage({
  workspace,
  settings,
  usedBytes,
  onUpdated,
}: WorkspaceSettingsPageProps) {
  const [wsName, setWsName] = useState(workspace.name);
  const [boardName, setBoardName] = useState(settings.board_name);
  const [retentionDays, setRetentionDays] = useState<number>(
    settings.retention_days,
  );
  const [chatLink, setChatLink] = useState(settings.chat_link ?? '');
  const [discordEnabled, setDiscordEnabled] = useState(
    settings.discord_notifications_enabled,
  );
  const [saving, setSaving] = useState(false);

  const quota = settings.storage_quota_bytes || 1073741824;
  const ratio = Math.min(1, usedBytes / quota);
  const pct = Math.round(ratio * 100);
  const barColor =
    ratio >= 0.95 ? '#DF2F4A' : ratio >= 0.8 ? '#FDAB3D' : '#0073EA';

  const handleSave = async () => {
    if (!wsName.trim() || !boardName.trim()) {
      toast.error('Workspace name and board name are required');
      return;
    }

    const trimmedChat = chatLink.trim();
    if (trimmedChat && !/^https?:\/\//i.test(trimmedChat)) {
      toast.error('Team chat link must start with http:// or https://');
      return;
    }

    setSaving(true);
    try {
      await Promise.all([
        updateWorkspaceName(workspace.id, wsName),
        updateWorkspaceSettings(workspace.id, {
          board_name: boardName.trim(),
          retention_days: retentionDays,
          chat_link: trimmedChat || null,
          discord_notifications_enabled: discordEnabled,
        }),
      ]);
      await onUpdated();
      toast.success('Workspace settings saved');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to save settings',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#323338]">
          Workspace settings
        </h1>
        <p className="text-sm text-[#676879]">
          Manage board naming, image retention, storage quota, and team
          notifications.
        </p>
      </div>

      {/* Storage Meter */}
      <div className="rounded-lg border border-[#E6E9EF] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#323338]">
            <HardDrive className="h-4 w-4 text-[#0073EA]" />
            Attachment storage
          </div>
          <span className="text-xs font-medium text-[#676879]">
            {formatBytes(usedBytes)} / {formatBytes(quota)} ({pct}%)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#ECEDF5]">
          <div
            className="h-full transition-all"
            style={{ width: `${pct}%`, backgroundColor: barColor }}
          />
        </div>
        <p className="text-xs text-[#676879]">
          Warnings appear at 80% capacity and new uploads pause at 95% to
          prevent failed writes.
        </p>
      </div>

      {/* General + Retention + Integrations */}
      <div className="rounded-lg border border-[#E6E9EF] bg-white p-5 space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#323338]">
            Workspace name
          </label>
          <Input value={wsName} onChange={(e) => setWsName(e.target.value)} />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#323338]">
            Main board title
          </label>
          <Input
            value={boardName}
            onChange={(e) => setBoardName(e.target.value)}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#323338]">
            Attachment retention period
          </label>
          <select
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            className="h-9 w-full rounded-md border border-[#D0D4E4] bg-white px-2.5 text-sm text-[#323338]"
          >
            <option value={30}>30 days</option>
            <option value={90}>90 days (default)</option>
          </select>
          <p className="mt-1 text-xs text-[#676879]">
            Changing retention affects only new uploads. Existing attachments
            keep their original expiration date.
          </p>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#323338]">
            Team chat link (optional)
          </label>
          <Input
            value={chatLink}
            onChange={(e) => setChatLink(e.target.value)}
            placeholder="https://discord.gg/... or https://chat.whatsapp.com/..."
          />
          <p className="mt-1 text-xs text-[#676879]">
            Shown as a quick external link in the sidebar.
          </p>
        </div>

        <label className="flex items-start gap-3 rounded-md border border-[#E6E9EF] bg-[#FAFBFC] p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={discordEnabled}
            onChange={(e) => setDiscordEnabled(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#C3C6D4] accent-[#0073EA]"
          />
          <div>
            <div className="text-sm font-medium text-[#323338]">
              Send task updates to Discord
            </div>
            <p className="text-xs text-[#676879]">
              Posts an embed when tasks are created, assigned, or change status
              (requires DISCORD_WEBHOOK_URL set in Edge Function secrets).
            </p>
          </div>
        </label>

        <div className="flex justify-end pt-2">
          <Button type="button" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save settings'}
          </Button>
        </div>
      </div>
    </div>
  );
}
