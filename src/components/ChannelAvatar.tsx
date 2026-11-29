import React, {useEffect, useState} from 'react';
import {Play} from 'lucide-react';
import {sanitizeExternalUrl} from '../lib/supabase';

interface ChannelAvatarProps {
  name: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const ChannelAvatar: React.FC<ChannelAvatarProps> = ({name, avatarUrl, size = 'md'}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = sanitizeExternalUrl(avatarUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  const dims =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-12 w-12 text-base'
        : 'h-10 w-10 text-sm';

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase();

  if (safeUrl && !imgFailed) {
    return (
      <img
        src={safeUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} rounded-full object-cover border border-slate-700/80 shrink-0 bg-slate-900`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full border border-slate-700/80 bg-gradient-to-br from-slate-800 to-slate-900 flex items-center justify-center font-semibold text-slate-200 shrink-0`}
      aria-label={name}
    >
      {initials || <Play className="h-4 w-4 text-rose-400" />}
    </div>
  );
};
