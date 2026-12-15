import { useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { UserAvatar } from '@/components/ui/user-avatar';
import { updateMyDisplayName, uploadMyAvatar } from '@/lib/api';
import { resizeAvatarImage } from '@/lib/image';
import type { Profile } from '@/types/board';

interface ProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: Profile;
  workspaceId: string;
  onUpdated: () => Promise<void>;
}

export function ProfileDialog({
  open,
  onOpenChange,
  profile,
  workspaceId,
  onUpdated,
}: ProfileDialogProps) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSaveName = async () => {
    const trimmed = displayName.trim();
    if (!trimmed) {
      toast.error('Display name cannot be empty');
      return;
    }
    setSaving(true);
    try {
      await updateMyDisplayName(profile.id, trimmed);
      await onUpdated();
      toast.success('Profile updated');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingAvatar(true);
    try {
      const resized = await resizeAvatarImage(file);
      await uploadMyAvatar(workspaceId, profile.id, resized);
      await onUpdated();
      toast.success('Avatar updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Avatar upload failed');
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Your profile</DialogTitle>
          <DialogDescription>
            Update your display name or workspace avatar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <UserAvatar
              name={profile.display_name}
              avatarPath={profile.avatar_path}
              userId={profile.id}
              size="lg"
            />
            <div>
              <input
                ref={fileRef}
                type="file"
                accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploadingAvatar}
                onClick={() => fileRef.current?.click()}
              >
                {uploadingAvatar ? 'Uploading...' : 'Upload photo'}
              </Button>
              <p className="mt-1 text-[11px] text-[#676879]">
                JPG or PNG, automatically resized to 256 px.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#323338]">
              Email
            </label>
            <Input value={profile.email ?? ''} disabled />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#323338]">
              Display name
            </label>
            <Input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleSaveName} disabled={saving}>
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
