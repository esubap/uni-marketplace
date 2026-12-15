import { Facebook, Instagram, Linkedin, Mail, MessageCircle, Send } from 'lucide-react';

interface SocialLinkItem {
  label: string;
  handle: string;
  href: string;
  badgeClass: string;
  icon: typeof Send;
}

const ADMIN_SOCIAL_LINKS: SocialLinkItem[] = [
  {
    label: 'Telegram',
    handle: '@esubap',
    href: 'https://t.me/esubap',
    badgeClass: 'bg-sky-500/15 text-sky-600 hover:bg-sky-500 hover:text-white dark:text-sky-300',
    icon: Send,
  },
  {
    label: 'WhatsApp',
    handle: '+251903974728',
    href: 'https://wa.me/251903974728',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 hover:bg-emerald-600 hover:text-white dark:text-emerald-300',
    icon: MessageCircle,
  },
  {
    label: 'Instagram',
    handle: '@esubap',
    href: 'https://instagram.com/esubap',
    badgeClass: 'bg-pink-500/15 text-pink-600 hover:bg-pink-600 hover:text-white dark:text-pink-300',
    icon: Instagram,
  },
  {
    label: 'LinkedIn',
    handle: '@esubap',
    href: 'https://linkedin.com/in/esubap',
    badgeClass: 'bg-blue-600/15 text-blue-600 hover:bg-blue-600 hover:text-white dark:text-blue-300',
    icon: Linkedin,
  },
  {
    label: 'Facebook',
    handle: '@esubap',
    href: 'https://facebook.com/esubap',
    badgeClass: 'bg-indigo-600/15 text-indigo-600 hover:bg-indigo-600 hover:text-white dark:text-indigo-300',
    icon: Facebook,
  },
  {
    label: 'Gmail',
    handle: 'sesuba21@gmail.com',
    href: 'mailto:sesuba21@gmail.com',
    badgeClass: 'bg-rose-500/15 text-rose-600 hover:bg-rose-600 hover:text-white dark:text-rose-300',
    icon: Mail,
  },
];

export function AdminSocialLinks({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {ADMIN_SOCIAL_LINKS.map((item) => {
        const Icon = item.icon;
        return (
          <a
            key={item.label}
            href={item.href}
            target={item.href.startsWith('mailto:') ? undefined : '_blank'}
            rel={item.href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
            title={`${item.label}: ${item.handle}`}
            className={`inline-flex items-center gap-2 rounded-xl border border-current/15 px-3 py-2 text-xs font-bold transition-all ${item.badgeClass}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{compact ? item.label : `${item.label} (${item.handle})`}</span>
          </a>
        );
      })}
    </div>
  );
}
