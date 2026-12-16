import { Instagram, MessageCircle, Send } from 'lucide-react';

interface SocialLinkItem {
  label: string;
  href: string;
  badgeClass: string;
  icon: typeof Send;
}

const ADMIN_SOCIAL_LINKS: SocialLinkItem[] = [
  {
    label: 'Telegram',
    href: 'https://t.me/esubap',
    badgeClass: 'bg-sky-500/15 text-sky-600 hover:bg-sky-500 hover:text-white dark:text-sky-300',
    icon: Send,
  },
  {
    label: 'Instagram',
    href: 'https://instagram.com/esubap',
    badgeClass: 'bg-pink-500/15 text-pink-600 hover:bg-pink-600 hover:text-white dark:text-pink-300',
    icon: Instagram,
  },
  {
    label: 'WhatsApp',
    href: 'https://wa.me/251903974728',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 hover:bg-emerald-600 hover:text-white dark:text-emerald-300',
    icon: MessageCircle,
  },
];

export function AdminSocialLinks() {
  return (
    <div className="grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5">
      {ADMIN_SOCIAL_LINKS.map((item) => {
        const Icon = item.icon;
        return (
          <a
            key={item.label}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.label}
            className={`inline-flex items-center justify-center gap-1 rounded-xl border border-current/20 px-2 py-2 text-[11px] font-extrabold whitespace-nowrap transition-colors sm:gap-2 sm:px-4 sm:py-2.5 sm:text-xs ${item.badgeClass}`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span>{item.label}</span>
          </a>
        );
      })}
    </div>
  );
}
