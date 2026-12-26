export type DeviceNotifPermission = NotificationPermission | 'unsupported';

const seededUsers = new Set<string>();
const announcedIds = new Set<string>();

export function isDeviceNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getDeviceNotificationPermission(): DeviceNotifPermission {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestDeviceNotificationPermission(): Promise<DeviceNotifPermission> {
  if (!isDeviceNotificationSupported()) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export interface DeviceNotifAction {
  action: string;
  title: string;
}

export async function showDeviceNotification(payload: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  notificationId?: string;
  convId?: string;
  actions?: DeviceNotifAction[];
}): Promise<boolean> {
  if (!isDeviceNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & {
    vibrate?: number[];
    renotify?: boolean;
    actions?: DeviceNotifAction[];
  } = {
    body: payload.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: payload.tag ?? `uni-${Date.now()}`,
    renotify: true,
    vibrate: [140, 60, 140],
    data: {
      url: payload.url ?? '/',
      notificationId: payload.notificationId ?? null,
      convId: payload.convId ?? null,
    },
    ...(payload.actions?.length ? { actions: payload.actions } : {}),
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // Fall back to standard Notification API below
  }

  try {
    const n = new Notification(payload.title, options);
    n.onclick = () => {
      window.focus();
      if (payload.url) {
        window.location.assign(payload.url);
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function isNotifSeededForUser(userId: string): boolean {
  return seededUsers.has(userId);
}

export function seedKnownNotifications(userId: string, ids: string[]): void {
  seededUsers.add(userId);
  for (const id of ids) announcedIds.add(id);
}

export function claimNotificationAnnouncement(id: string): boolean {
  if (announcedIds.has(id)) return false;
  announcedIds.add(id);
  return true;
}

export function resetNotificationTracker(): void {
  seededUsers.clear();
  announcedIds.clear();
}
