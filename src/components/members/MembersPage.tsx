import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  adminCreateMember,
  adminRemoveMember,
  adminResetMemberPassword,
  adminSetMemberRole,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { UserAvatar } from '@/components/ui/user-avatar';
import type { WorkspaceMember, WorkspaceRole } from '@/types/board';

const InviteSchema = z.object({
  email: z.string().trim().email('Valid email required'),
  display_name: z.string().trim().min(1, 'Display name required').max(100),
  role: z.enum(['member', 'admin']),
});

type InviteValues = z.infer<typeof InviteSchema>;

interface MembersPageProps {
  workspaceId: string;
  currentUserId: string;
  members: WorkspaceMember[];
}

export function MembersPage({
  workspaceId,
  currentUserId,
  members,
}: MembersPageProps) {
  const queryClient = useQueryClient();
  const [issuedSecret, setIssuedSecret] = useState<{
    email: string;
    password: string;
    label: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [memberToRemove, setMemberToRemove] = useState<WorkspaceMember | null>(
    null,
  );
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<InviteValues>({
    resolver: zodResolver(InviteSchema),
    defaultValues: { email: '', display_name: '', role: 'member' },
  });

  const refreshMembers = async () => {
    await queryClient.invalidateQueries({ queryKey: ['members', workspaceId] });
  };

  const onCreateMember = async (values: InviteValues) => {
    try {
      const res = await adminCreateMember({
        workspace_id: workspaceId,
        email: values.email,
        display_name: values.display_name,
        role: values.role,
      });
      setIssuedSecret({
        email: res.email,
        password: res.temp_password,
        label: `Created account for ${res.display_name}`,
      });
      setCopied(false);
      reset();
      await refreshMembers();
      toast.success(`Added ${res.display_name}`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to create member',
      );
    }
  };

  const handleResetPassword = async (member: WorkspaceMember) => {
    setBusyUserId(member.user_id);
    try {
      const res = await adminResetMemberPassword({
        workspace_id: workspaceId,
        user_id: member.user_id,
      });
      setIssuedSecret({
        email: member.profile.email ?? member.profile.display_name,
        password: res.temp_password,
        label: `Temporary password reset for ${member.profile.display_name}`,
      });
      setCopied(false);
      toast.success('Temporary password generated');
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to reset password',
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRoleChange = async (
    member: WorkspaceMember,
    role: WorkspaceRole,
  ) => {
    setBusyUserId(member.user_id);
    try {
      await adminSetMemberRole({
        workspace_id: workspaceId,
        user_id: member.user_id,
        role,
      });
      await refreshMembers();
      toast.success(`Updated role for ${member.profile.display_name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update role');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!memberToRemove) return;
    setBusyUserId(memberToRemove.user_id);
    try {
      await adminRemoveMember({
        workspace_id: workspaceId,
        user_id: memberToRemove.user_id,
      });
      await refreshMembers();
      await queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
      toast.success(`Removed ${memberToRemove.profile.display_name}`);
      setMemberToRemove(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Failed to remove member',
      );
    } finally {
      setBusyUserId(null);
    }
  };

  const copyPassword = async () => {
    if (!issuedSecret) return;
    await navigator.clipboard.writeText(issuedSecret.password);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#323338]">Team members</h1>
        <p className="text-sm text-[#676879]">
          Invite-only access. Create member accounts and share temporary
          passwords privately.
        </p>
      </div>

      {/* One-time temporary password banner */}
      {issuedSecret && (
        <div
          data-testid="temp-password-banner"
          className="rounded-lg border border-[#0073EA] bg-[#F2F7FF] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-[#323338]">
                {issuedSecret.label}
              </div>
              <p className="text-xs text-[#676879]">
                Share this privately; the member must change it on first login.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIssuedSecret(null)}
              className="text-xs text-[#676879] hover:underline"
            >
              Dismiss
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#676879]">
              {issuedSecret.email}:
            </span>
            <code
              data-testid="temp-password-value"
              className="rounded border border-[#D0D4E4] bg-white px-2.5 py-1 font-mono text-sm font-semibold text-[#323338]"
            >
              {issuedSecret.password}
            </code>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={copyPassword}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#00C875]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Add Member Form */}
      <form
        onSubmit={handleSubmit(onCreateMember)}
        className="rounded-lg border border-[#E6E9EF] bg-white p-4"
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#323338]">
          <UserPlus className="h-4 w-4 text-[#0073EA]" />
          Add workspace member
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <Input placeholder="Email address" {...register('email')} />
            {errors.email && (
              <p className="mt-1 text-xs text-[#DF2F4A]">
                {errors.email.message}
              </p>
            )}
          </div>
          <div>
            <Input placeholder="Full name" {...register('display_name')} />
            {errors.display_name && (
              <p className="mt-1 text-xs text-[#DF2F4A]">
                {errors.display_name.message}
              </p>
            )}
          </div>
          <div>
            <select
              {...register('role')}
              className="h-9 w-full rounded-md border border-[#D0D4E4] bg-white px-2.5 text-sm text-[#323338]"
            >
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create member'}
            </Button>
          </div>
        </div>
      </form>

      {/* Member Table */}
      <div className="overflow-x-auto rounded-lg border border-[#E6E9EF] bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E6E9EF] bg-[#FAFBFC] text-xs font-medium text-[#676879]">
              <th className="px-4 py-2.5">Member</th>
              <th className="px-4 py-2.5">Email</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.user_id} className="border-b border-[#E6E9EF] last:border-b-0">
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <UserAvatar
                      name={m.profile.display_name}
                      avatarPath={m.profile.avatar_path}
                      userId={m.user_id}
                      size="sm"
                    />
                    <span className="font-medium text-[#323338]">
                      {m.profile.display_name}
                      {m.user_id === currentUserId && (
                        <span className="ml-1.5 text-xs text-[#676879]">
                          (you)
                        </span>
                      )}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-2.5 text-xs text-[#676879]">
                  {m.profile.email ?? '—'}
                </td>
                <td className="px-4 py-2.5">
                  <select
                    aria-label={`Role for ${m.profile.display_name}`}
                    value={m.role}
                    disabled={busyUserId === m.user_id}
                    onChange={(e) =>
                      handleRoleChange(m, e.target.value as WorkspaceRole)
                    }
                    className="h-8 rounded border border-[#D0D4E4] bg-white px-2 text-xs text-[#323338]"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyUserId === m.user_id}
                      onClick={() => handleResetPassword(m)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Reset password
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={
                        busyUserId === m.user_id || m.user_id === currentUserId
                      }
                      onClick={() => setMemberToRemove(m)}
                      className="text-[#DF2F4A] hover:bg-[#DF2F4A]/10 hover:text-[#DF2F4A]"
                      aria-label={`Remove ${m.profile.display_name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={Boolean(memberToRemove)}
        onOpenChange={(open) => !open && setMemberToRemove(null)}
        title="Remove workspace member?"
        description={
          memberToRemove
            ? `${memberToRemove.profile.display_name} will lose access immediately and their assigned tasks will become unassigned.`
            : ''
        }
        confirmLabel="Remove member"
        loading={Boolean(busyUserId)}
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
