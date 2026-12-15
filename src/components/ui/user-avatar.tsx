import { useEffect, useState } from 'react';
import { getAvatarSignedUrl } from '@/lib/api';
import { getInitials, getInitialsColor } from '@/lib/constants';
import { cn } from '@/lib/utils';

interface UserAvatarProps {
  name?: string | null;
  avatarPath?: string | null;
  userId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  md: 'h-8 w-8 text-xs',
  lg: 'h-14 w-14 text-lg',
};

export function UserAvatar({
  name,
  avatarPath,
  userId,
  size = 'sm',
  className,
}: UserAvatarProps) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!avatarPath) {
      setImgUrl(null);
      return;
    }
    getAvatarSignedUrl(avatarPath)
      .then((url) => {
        if (active) setImgUrl(url);
      })
      .catch(() => {
        if (active) setImgUrl(null);
      });
    return () => {
      active = false;
    };
  }, [avatarPath]);

  const displayName = name || 'Member';
  const bg = getInitialsColor(userId || displayName);

  if (imgUrl) {
    return (
      <img
        src={imgUrl}
        alt={displayName}
        title={displayName}
        className={cn(
          'shrink-0 rounded-full object-cover border border-[#E6E9EF]',
          SIZE_CLASSES[size],
          className,
        )}
      />
    );
  }

  return (
    <span
      title={displayName}
      style={{ backgroundColor: bg }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {getInitials(displayName)}
    </span>
  );
}
