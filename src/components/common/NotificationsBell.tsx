import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Bell, BellRing, Check, CheckCheck, CornerUpLeft, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  deleteNotification,
  fetchNotifications,
  markAllNotificationsRead,
  markConversationMessagesRead,
  markNotificationRead,
} from '@/services/marketplaceService';
import { supabase } from '@/services/supabase';
import type { NotificationItem } from '@/types';
import { formatChatPreview, parsePurchaseInquiry } from '@/utils/chatMedia';
import { LocalizedChatPreview, TranslatedText } from '@/components/common/TranslatedText';
import { cn } from '@/utils/cn';
import {
  claimNotificationAnnouncement,
  getDeviceNotificationPermission,
  isNotifSeededForUser,
  requestDeviceNotificationPermission,
  resetNotificationTracker,
  seedKnownNotifications,
  showDeviceNotification,
  type DeviceNotifPermission,
} from '@/utils/deviceNotifications';
import { useAutoTranslate } from '@/utils/translateText';

function NotificationTitle({ title }: { title: string }) {
  const { t } = useTranslation();
  const prFrom = title.match(/^New Purchase Request from (.+)$/i);
  if (prFrom) return <>{t('market.newPurchaseRequestFrom', { name: prFrom[1] })}</>;
  if (/^New Purchase Request$/i.test(title.trim())) return <>{t('market.newPurchaseRequestTitle')}</>;
  if (/^Purchase Request Accepted$/i.test(title.trim())) return <>{t('market.requestAcceptedTitle')}</>;
  if (/^Purchase Request Declined$/i.test(title.trim())) return <>{t('market.requestDeclinedTitle')}</>;
  if (/^Purchase Completed$/i.test(title.trim())) return <>{t('market.requestCompletedTitle')}</>;
  if (/^Purchase Request Cancelled$/i.test(title.trim())) return <>{t('market.requestCancelledTitle')}</>;
  const msgFrom = title.match(/^New message from (.+)$/i);
  if (msgFrom) return <>{t('market.newMessageFrom', { name: msgFrom[1] })}</>;
  return <TranslatedText text={title} fallback={title} />;
}

function NotificationBody({ body }: { body: string }) {
  const { t, i18n } = useTranslation();
  const acceptedMatch = body.match(
    /^Your purchase request for "(.+?)" was accepted by (.+?)\.(?:\s*You can now chat with the seller\.?)?$/i
  );
  const declinedMatch = body.match(/^Your purchase request for "(.+?)" was declined by (.+?)\.?$/i);
  const completedMatch = body.match(
    /^Your purchase of "(.+?)" with (.+?) has been marked as completed\.?$/i
  );
  const cancelledMatch = body.match(/^(.+?) cancelled their purchase request for "(.+?)"\.?$/i);
  const offerMatch = body.match(/^(.+?) sent an offer for "(.+?)"$/i);
  const statusMatch = body.match(/^Your request for "(.+?)" is now ([a-z]+)\.?$/i);

  const rawTitle = acceptedMatch
    ? acceptedMatch[1]
    : declinedMatch
      ? declinedMatch[1]
      : completedMatch
        ? completedMatch[1]
        : cancelledMatch
          ? cancelledMatch[2]
          : offerMatch
            ? offerMatch[2]
            : statusMatch
              ? statusMatch[1]
              : null;
  const translatedTitle = useAutoTranslate(rawTitle, i18n.language);

  if (acceptedMatch) {
    return (
      <>
        {t('market.requestAcceptedBody', {
          title: translatedTitle || acceptedMatch[1],
          seller: acceptedMatch[2],
        })}
      </>
    );
  }
  if (declinedMatch) {
    return (
      <>
        {t('market.requestDeclinedBody', {
          title: translatedTitle || declinedMatch[1],
          seller: declinedMatch[2],
        })}
      </>
    );
  }
  if (completedMatch) {
    return (
      <>
        {t('market.requestCompletedBody', {
          title: translatedTitle || completedMatch[1],
          seller: completedMatch[2],
        })}
      </>
    );
  }
  if (cancelledMatch) {
    return (
      <>
        {t('market.requestCancelledBody', {
          buyer: cancelledMatch[1],
          title: translatedTitle || cancelledMatch[2],
        })}
      </>
    );
  }
  if (offerMatch) {
    return (
      <>
        {t('market.offerSentFor', {
          name: offerMatch[1],
          title: translatedTitle || offerMatch[2],
        })}
      </>
    );
  }
  if (statusMatch) {
    return (
      <>
        {t('market.requestStatusUpdate', {
          title: translatedTitle || statusMatch[1],
          status: statusMatch[2],
        })}
      </>
    );
  }
  if (parsePurchaseInquiry(body)) {
    return <LocalizedChatPreview content={body} />;
  }
  return <LocalizedChatPreview content={body} />;
}

export function NotificationsBell() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const instanceId = useId();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [notifPerm, setNotifPerm] = useState<DeviceNotifPermission>(() =>
    getDeviceNotificationPermission()
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  const formatAlertTitle = useCallback(
    (title: string) => {
      const prFrom = title.match(/^New Purchase Request from (.+)$/i);
      if (prFrom) return t('market.newPurchaseRequestFrom', { name: prFrom[1] });
      if (/^New Purchase Request$/i.test(title.trim())) return t('market.newPurchaseRequestTitle');
      if (/^Purchase Request Accepted$/i.test(title.trim())) return t('market.requestAcceptedTitle');
      if (/^Purchase Request Declined$/i.test(title.trim())) return t('market.requestDeclinedTitle');
      if (/^Purchase Completed$/i.test(title.trim())) return t('market.requestCompletedTitle');
      if (/^Purchase Request Cancelled$/i.test(title.trim())) return t('market.requestCancelledTitle');
      const msgFrom = title.match(/^New message from (.+)$/i);
      if (msgFrom) return t('market.newMessageFrom', { name: msgFrom[1] });
      return title;
    },
    [t]
  );

  const getConvIdFromLink = (link?: string | null) => link?.match(/[?&]conv=([^&]+)/)?.[1] ?? null;

  const getReplyLink = (link?: string | null) => {
    if (!link) return '/messages';
    if (!link.startsWith('/messages')) return link;
    return link.includes('reply=1') ? link : `${link}${link.includes('?') ? '&' : '?'}reply=1`;
  };

  const handleQuickMarkRead = useCallback(
    async (item: { id: string; link?: string | null }) => {
      if (!user) return;
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      await markNotificationRead(item.id);
      const convId = getConvIdFromLink(item.link);
      if (convId) {
        await markConversationMessagesRead(convId, user.id);
      }
    },
    [user]
  );

  const announceIfFresh = useCallback(
    (item: NotificationItem) => {
      if (item.is_read || !claimNotificationAnnouncement(item.id)) return;

      const alertTitle = formatAlertTitle(item.title);
      const alertBody = formatChatPreview(item.body, t);

      const targetConvId = getConvIdFromLink(item.link);
      const currentConv =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('conv')
          : null;
      const inSameVisibleChat =
        typeof window !== 'undefined' &&
        !document.hidden &&
        window.location.pathname === '/messages' &&
        Boolean(targetConvId) &&
        currentConv === targetConvId;

      if (inSameVisibleChat) return;

      const isMessageNotif = item.type === 'message' || Boolean(item.link?.startsWith('/messages'));
      const replyUrl = isMessageNotif ? getReplyLink(item.link) : item.link;

      if (typeof document !== 'undefined' && !document.hidden) {
        showToast(`${alertTitle} — ${alertBody}`, {
          variant: 'info',
          durationMs: isMessageNotif ? 4800 : 3600,
          actions: isMessageNotif
            ? [
                {
                  label: t('market.reply'),
                  to: replyUrl || '/messages',
                  primary: true,
                  onClick: () => void handleQuickMarkRead(item),
                },
                {
                  label: t('market.markAsRead'),
                  onClick: () => void handleQuickMarkRead(item),
                },
              ]
            : item.link
              ? [{ label: 'View', to: item.link, primary: true }]
              : undefined,
        });
      }

      if (
        (typeof document !== 'undefined' && document.hidden) ||
        window.location.pathname !== '/messages' ||
        currentConv !== targetConvId
      ) {
        void showDeviceNotification({
          title: alertTitle,
          body: alertBody,
          url: item.link || '/',
          tag: item.link || item.id,
          notificationId: item.id,
          convId: targetConvId ?? undefined,
          actions: isMessageNotif
            ? [
                { action: 'reply', title: t('market.reply') },
                { action: 'mark_read', title: t('market.markAsRead') },
              ]
            : undefined,
        });
      }
    },
    [formatAlertTitle, handleQuickMarkRead, showToast, t]
  );

  useEffect(() => {
    if (!open) return;
    setNotifPerm(getDeviceNotificationPermission());
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const load = useCallback(async () => {
    if (!user) {
      resetNotificationTracker();
      setItems([]);
      return;
    }
    try {
      const list = await fetchNotifications(user.id);
      if (!isNotifSeededForUser(user.id)) {
        seedKnownNotifications(
          user.id,
          list.map((n) => n.id)
        );
      } else {
        for (const n of list) {
          announceIfFresh(n);
        }
      }
      setItems(list);
    } catch {
      // Ignore transient notification fetch errors
    }
  }, [announceIfFresh, user]);

  useEffect(() => {
    if (!user) return;
    void load();

    const uniqueTopic = `market_notif_${user.id}_${instanceId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    try {
      if (supabase) {
        channel = supabase
          .channel(uniqueTopic)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'notifications',
              filter: `user_id=eq.${user.id}`,
            },
            (payload) => {
              if (payload.eventType === 'INSERT' && payload.new && typeof payload.new === 'object' && 'id' in payload.new) {
                const incoming = payload.new as NotificationItem;
                announceIfFresh(incoming);
                setItems((prev) => {
                  return prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev].slice(0, 30);
                });
              } else {
                void load();
              }
            }
          )
          .subscribe();
      }
    } catch (err) {
      console.warn('Notification realtime subscription skipped:', err);
    }

    const onLocalSync = () => void load();
    const onSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        notificationId?: string | null;
        convId?: string | null;
      } | null;
      if (payload?.type !== 'UNI_MARK_NOTIFICATION_READ') return;
      if (payload.notificationId) {
        setItems((prev) =>
          prev.map((n) => (n.id === payload.notificationId ? { ...n, is_read: true } : n))
        );
        void markNotificationRead(payload.notificationId);
      }
      if (payload.convId) {
        void markConversationMessagesRead(payload.convId, user.id);
      }
    };
    window.addEventListener('uni-notifications-updated', onLocalSync);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    const timer = window.setInterval(() => void load(), 10000);
    return () => {
      window.removeEventListener('uni-notifications-updated', onLocalSync);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      window.clearInterval(timer);
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [announceIfFresh, instanceId, load, user]);

  if (!user) return null;
  const unread = items.filter((n) => !n.is_read).length;

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && unread > 0) {
        setItems((list) => list.map((n) => ({ ...n, is_read: true })));
        void markAllNotificationsRead(user.id);
      }
      return next;
    });
  };

  const handleClick = async (item: NotificationItem) => {
    if (!item.is_read) {
      setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)));
      await markNotificationRead(item.id);
    }
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  const handleDismiss = async (id: string) => {
    setItems((prev) => prev.filter((n) => n.id !== id));
    await deleteNotification(id);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={t('nav.notifications')}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-14 z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-navy-700 dark:bg-navy-900 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5 dark:border-navy-700">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('nav.closeMenu')}
                title="Close"
                className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
              >
                <X className="h-3.5 w-3.5" />
              </button>
              <span className="text-xs font-extrabold">{t('nav.notifications')}</span>
            </div>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => {
                  setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
                  void markAllNotificationsRead(user.id);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 hover:underline dark:text-teal-400"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>
          {notifPerm === 'default' && (
            <button
              type="button"
              onClick={() => {
                void requestDeviceNotificationPermission().then((perm) => {
                  setNotifPerm(perm);
                  if (perm === 'granted') {
                    void showDeviceNotification({
                      title: 'Uni Marketplace Alerts Enabled',
                      body: 'You will now receive message and purchase alerts in your notification bar.',
                      url: '/messages',
                      tag: 'uni-enabled',
                    });
                    showToast('Control panel alerts enabled!', { variant: 'success', durationMs: 3000 });
                  }
                });
              }}
              className="flex w-full items-center justify-center gap-1.5 border-b border-teal-200/70 bg-teal-50/80 px-3 py-2 text-[11px] font-bold text-teal-700 transition-colors hover:bg-teal-100/80 dark:border-teal-500/20 dark:bg-teal-500/10 dark:text-teal-300"
            >
              <BellRing className="h-3.5 w-3.5 shrink-0" />
              <span>Turn on phone control panel alerts</span>
            </button>
          )}
          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-navy-800">
            {items.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500">No notifications yet.</p>
            ) : (
              items.map((item) => {
                const isMsg = item.type === 'message' || Boolean(item.link?.startsWith('/messages'));
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex items-start gap-2 px-3.5 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-navy-800',
                      !item.is_read && 'bg-teal-50/60 dark:bg-teal-500/10'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => void handleClick(item)}
                        className="w-full text-left"
                      >
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          <NotificationTitle title={item.title} />
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <NotificationBody body={item.body} />
                        </p>
                      </button>

                      {isMsg && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void handleQuickMarkRead(item);
                              setOpen(false);
                              navigate(getReplyLink(item.link));
                            }}
                            className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-2 py-0.5 text-[10px] font-bold text-white transition-colors hover:bg-teal-700"
                          >
                            <CornerUpLeft className="h-2.5 w-2.5" />
                            <span>{t('market.reply')}</span>
                          </button>
                          {!item.is_read && (
                            <button
                              type="button"
                              onClick={() => void handleQuickMarkRead(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
                            >
                              <Check className="h-2.5 w-2.5" />
                              <span>{t('market.markAsRead')}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDismiss(item.id)}
                      aria-label="Remove notification"
                      title="Remove"
                      className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
