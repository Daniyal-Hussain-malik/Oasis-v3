const CACHE_PREFIX = 'oasis_pwa_snapshot_v1:';

export interface OfflineSnapshot<T> {
  data: T;
  cachedAt: string;
}

export const OFFLINE_KEYS = {
  menu: 'dining_menu',
  diningSession: 'dining_session',
  diningOrders: 'dining_orders',
  guestStay: 'guest_stay',
  roomContext: (room: string) => `room_context:${room.trim().toLowerCase()}`,
} as const;

export function saveOfflineSnapshot<T>(key: string, data: T): void {
  try {
    const payload: OfflineSnapshot<T> = {
      data,
      cachedAt: new Date().toISOString(),
    };
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    /* ignore storage quota errors */
  }
}

export function loadOfflineSnapshot<T>(key: string): OfflineSnapshot<T> | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSnapshot<T>;
    if (!parsed || !('data' in parsed) || !parsed.cachedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function removeOfflineSnapshot(key: string): void {
  try {
    localStorage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch {
    /* ignore */
  }
}

export function clearGuestOfflineSnapshots(): void {
  removeOfflineSnapshot(OFFLINE_KEYS.diningSession);
  removeOfflineSnapshot(OFFLINE_KEYS.diningOrders);
  removeOfflineSnapshot(OFFLINE_KEYS.guestStay);
}

export function isOfflineOrNetworkError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = err instanceof Error ? err.message : String(err || '');
  return /cannot be reached|failed to fetch|networkerror|network request failed|load failed|timed out/i.test(msg);
}

export function formatCachedTime(iso?: string | null): string {
  if (!iso) return 'recently';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'recently';
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
