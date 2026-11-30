import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BedDouble,
  CheckCircle2,
  Search,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import { adminApi } from '@/src/lib/api';
import { cn } from '@/src/lib/utils';

export type HousekeepingStatus = 'clean' | 'dirty' | 'occupied' | 'inspected';

export interface DashboardRoom {
  _id: string | number;
  roomNo: string;
  floor?: string;
  status?: 'active' | 'out_of_order';
  housekeeping?: HousekeepingStatus;
  roomType?: { name?: string };
  occupied?: boolean;
  arrivingToday?: boolean;
  activeStay?: {
    bookingNumber: string;
    guestName: string;
    checkOut: string;
  } | null;
}

const STATUS_META: Record<
  HousekeepingStatus,
  {
    label: string;
    shortLabel: string;
    dotClass: string;
    badgeClass: string;
    cardClass: string;
    activeBtnClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  clean: {
    label: 'Clean',
    shortLabel: 'Clean',
    dotClass: 'bg-emerald-500',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    cardClass: 'border-emerald-500/25 bg-emerald-500/[0.03]',
    activeBtnClass: 'bg-emerald-600 text-white border-emerald-600 shadow-xs',
    icon: Sparkles,
  },
  dirty: {
    label: 'Dirty',
    shortLabel: 'Dirty',
    dotClass: 'bg-amber-500',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300',
    cardClass: 'border-amber-500/40 bg-amber-500/[0.06]',
    activeBtnClass: 'bg-amber-600 text-white border-amber-600 shadow-xs',
    icon: AlertCircle,
  },
  occupied: {
    label: 'Occupied',
    shortLabel: 'Occ',
    dotClass: 'bg-sky-500',
    badgeClass: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-400',
    cardClass: 'border-sky-500/30 bg-sky-500/[0.04]',
    activeBtnClass: 'bg-sky-600 text-white border-sky-600 shadow-xs',
    icon: BedDouble,
  },
  inspected: {
    label: 'Inspected',
    shortLabel: 'Insp',
    dotClass: 'bg-teal-500',
    badgeClass: 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-400',
    cardClass: 'border-teal-500/25 bg-teal-500/[0.03]',
    activeBtnClass: 'bg-teal-600 text-white border-teal-600 shadow-xs',
    icon: ShieldCheck,
  },
};

const QUICK_TOGGLES: HousekeepingStatus[] = ['clean', 'dirty', 'occupied', 'inspected'];

type FilterKey = 'all' | HousekeepingStatus | 'out_of_order';

export function RoomStatusBoard({
  rooms,
  onRoomUpdated,
}: {
  rooms: DashboardRoom[];
  onRoomUpdated?: (roomId: string | number, nextStatus: HousekeepingStatus) => void;
}) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useState<Record<string, HousekeepingStatus>>({});

  const normalizedRooms = useMemo(() => {
    return rooms.map((r) => {
      const key = String(r._id);
      const effectiveHousekeeping: HousekeepingStatus =
        optimistic[key] || r.housekeeping || (r.occupied ? 'occupied' : 'clean');
      return {
        ...r,
        effectiveHousekeeping,
      };
    });
  }, [rooms, optimistic]);

  const counts = useMemo(() => {
    const out = {
      all: normalizedRooms.length,
      clean: 0,
      dirty: 0,
      occupied: 0,
      inspected: 0,
      out_of_order: 0,
    };
    for (const r of normalizedRooms) {
      if (r.status === 'out_of_order') {
        out.out_of_order += 1;
      } else {
        out[r.effectiveHousekeeping] += 1;
      }
    }
    return out;
  }, [normalizedRooms]);

  const visibleRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return normalizedRooms.filter((r) => {
      if (filter === 'out_of_order') {
        if (r.status !== 'out_of_order') return false;
      } else if (filter !== 'all') {
        if (r.status === 'out_of_order') return false;
        if (filter === 'occupied') {
          if (r.effectiveHousekeeping !== 'occupied' && !r.occupied) return false;
        } else if (r.effectiveHousekeeping !== filter) {
          return false;
        }
      }
      if (q) {
        const hay = `${r.roomNo} ${r.roomType?.name || ''} ${r.floor || ''} ${r.activeStay?.guestName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [normalizedRooms, filter, search]);

  async function setRoomStatus(room: DashboardRoom & { effectiveHousekeeping: HousekeepingStatus }, next: HousekeepingStatus) {
    if (room.status === 'out_of_order' || room.effectiveHousekeeping === next) return;
    const idKey = String(room._id);
    const prev = room.effectiveHousekeeping;

    setOptimistic((m) => ({ ...m, [idKey]: next }));
    setSavingId(idKey);

    try {
      await adminApi(`/admin/rooms/${room._id}`, {
        method: 'PATCH',
        body: { housekeeping: next },
      });
      toast.success(`Hut ${room.roomNo} marked ${STATUS_META[next].label}`);
      onRoomUpdated?.(room._id, next);
    } catch (err: any) {
      setOptimistic((m) => ({ ...m, [idKey]: prev }));
      toast.error(err.message || `Could not update Hut ${room.roomNo}`);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2 className="h-4 w-4 text-accent" />
            Room Status &amp; Housekeeping
          </CardTitle>
          <CardDescription>
            Live floor-staff board across all huts — tap a status to toggle Clean, Dirty, Occupied, or Inspected.
          </CardDescription>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-8 pl-8 text-xs"
              placeholder="Filter hut # or guest…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button asChild variant="outline" size="sm" className="h-8 text-xs w-full sm:w-auto">
            <Link to="/admin/rooms">Full Inventory</Link>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Status Summary Filter Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              filter === 'all'
                ? 'border-foreground bg-foreground text-background'
                : 'border-border bg-secondary/40 text-muted-foreground hover:text-foreground',
            )}
          >
            <span>All Huts</span>
            <span className="font-mono tabular-nums opacity-80">{counts.all}</span>
          </button>

          {QUICK_TOGGLES.map((key) => {
            const meta = STATUS_META[key];
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(active ? 'all' : key)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  active
                    ? meta.badgeClass + ' ring-1 ring-current'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                )}
              >
                <span className={cn('h-2 w-2 rounded-full', meta.dotClass)} />
                <span>{meta.label}</span>
                <span className="font-mono tabular-nums">{counts[key]}</span>
              </button>
            );
          })}

          {counts.out_of_order > 0 && (
            <button
              type="button"
              onClick={() => setFilter(filter === 'out_of_order' ? 'all' : 'out_of_order')}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                filter === 'out_of_order'
                  ? 'border-destructive/50 bg-destructive/10 text-destructive'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              <Wrench className="h-3 w-3" />
              <span>Out of Order</span>
              <span className="font-mono tabular-nums">{counts.out_of_order}</span>
            </button>
          )}
        </div>

        {/* Rooms Grid */}
        {visibleRooms.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {rooms.length === 0 ? 'Loading room status…' : 'No huts match this status filter.'}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {visibleRooms.map((room) => {
              const isOut = room.status === 'out_of_order';
              const current = room.effectiveHousekeeping;
              const meta = STATUS_META[current];
              const StatusIcon = isOut ? Wrench : meta.icon;
              const busy = savingId === String(room._id);

              return (
                <div
                  key={room._id || room.roomNo}
                  className={cn(
                    'flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                    isOut ? 'border-border bg-muted/40 opacity-70' : meta.cardClass,
                  )}
                >
                  {/* Top Info */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-base font-bold tracking-tight text-foreground">
                          Hut {room.roomNo}
                        </p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {room.roomType?.name || 'Room'}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold',
                          isOut ? 'border-border bg-muted text-muted-foreground' : meta.badgeClass,
                        )}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {isOut ? 'Out of Order' : meta.label}
                      </span>
                    </div>

                    {room.occupied && room.activeStay ? (
                      <p className="truncate rounded-md bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                        In-House · {room.activeStay.guestName}
                      </p>
                    ) : room.arrivingToday ? (
                      <p className="truncate rounded-md bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">
                        Arrival due today
                      </p>
                    ) : null}
                  </div>

                  {/* Quick Visual Toggle */}
                  {isOut ? (
                    <div className="rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-center text-[11px] text-muted-foreground">
                      Marked Out of Order
                    </div>
                  ) : (
                    <div
                      className="grid grid-cols-4 gap-1 rounded-lg border border-border/80 bg-background/80 p-1"
                      role="group"
                      aria-label={`Set housekeeping status for Hut ${room.roomNo}`}
                    >
                      {QUICK_TOGGLES.map((opt) => {
                        const optMeta = STATUS_META[opt];
                        const isSelected = current === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={busy}
                            onClick={() => setRoomStatus(room, opt)}
                            title={`Mark Hut ${room.roomNo} as ${optMeta.label}`}
                            className={cn(
                              'rounded-md border px-1 py-1 text-[10px] font-semibold transition-all cursor-pointer disabled:opacity-60',
                              isSelected
                                ? optMeta.activeBtnClass
                                : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
                            )}
                          >
                            {optMeta.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
