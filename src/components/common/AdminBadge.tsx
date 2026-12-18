import { ShieldCheck } from 'lucide-react';
import { cn } from '@/utils/cn';
import { isSuperAdminEmail } from '@/utils/profile';

interface AdminBadgeProps {
  email?: string | null;
  className?: string;
}

/**
 * Gradient ADMIN pill displayed beside the Super Admin's name across chats, profiles, and listings.
 */
export function AdminBadge({ email, className }: AdminBadgeProps) {
  if (!isSuperAdminEmail(email)) return null;

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full border border-white/25 bg-gradient-to-r from-violet-600 via-fuchsia-500 to-amber-500 px-2 py-0.5 text-[10px] font-extrabold uppercase leading-none tracking-wider text-white shadow-sm',
        className
      )}
    >
      <ShieldCheck className="h-3 w-3 shrink-0" />
      <span>ADMIN</span>
    </span>
  );
}
