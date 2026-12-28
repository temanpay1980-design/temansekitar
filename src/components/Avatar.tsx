import { useState } from 'react';
import { getInitials } from '../utils/security';
import { Users } from 'lucide-react';

interface AvatarProps {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  isGroup?: boolean;
  ring?: boolean;
}

const SIZE_MAP = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-xl',
};

export function Avatar({ name, src, size = 'md', isOnline, isGroup, ring }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className={`relative shrink-0 ${ring ? 'p-[2px] rounded-full bg-gradient-to-tr from-teal-500 to-violet-600' : ''}`}>
      <div
        className={`${SIZE_MAP[size]} rounded-full overflow-hidden flex items-center justify-center font-semibold text-white bg-gradient-to-br from-teal-600 to-violet-600 select-none ${
          ring ? 'ring-2 ring-white dark:ring-slate-900' : ''
        }`}
      >
        {isGroup ? (
          <Users className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
        ) : src && !failed ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(name) || 'TS'}</span>
        )}
      </div>
      {isOnline && !isGroup && (
        <span
          title="Online"
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
        />
      )}
    </div>
  );
}
