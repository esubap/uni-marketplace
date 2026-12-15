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
    <div className="flex flex-wrap items-center gap-2.5">
      {ADMIN_SOCIAL_LINKS.map((item) => {
        const Icon = item.icon;
        return (
          <a
            key={item.label}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.label}
            className={`inline-flex items-center gap-2 rounded-xl border border-current/20 px-4 py-2.5 text-xs font-extrabold transition-colors ${item.badgeClass}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </a>
        );
      })}
    </div>
  );
}
