import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, Globe, Printer, QrCode, RefreshCw, RotateCcw, Search, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { RoomQrPreviewCard } from '@/src/components/admin/RoomQrCard';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/src/components/ui/select';
import { Switch } from '@/src/components/ui/switch';
import { adminApi, api } from '@/src/lib/api';
import { AdminLayout } from '@/src/pages/admin/AdminLayout';

export function RoomQrCodesPage() {
  const [rooms, setRooms] = useState<any[]>([]);
  const [roomTypes, setRoomTypes] = useState<any[]>([]);
  const [hotelName, setHotelName] = useState('Oasis Resort Skardu');
  const [loading, setLoading] = useState(true);

  const [baseUrl, setBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://oasisresort.pk',
  );
  const [tagline, setTagline] = useState('Scan to browse our menu & order directly to your hut');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [includeOutOfOrder, setIncludeOutOfOrder] = useState(false);

  const [customRoomNo, setCustomRoomNo] = useState('');
  const [customRoomType, setCustomRoomType] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, rt, hotel] = await Promise.all([
        adminApi<any[]>('/admin/rooms'),
        adminApi<any[]>('/admin/room-types'),
        api<any>('/public/hotel').catch(() => null),
      ]);
      setRooms(r || []);
      setRoomTypes(rt || []);
      if (hotel?.name) setHotelName(hotel.name);
    } catch (err: any) {
      toast.error(err.message || 'Could not load rooms inventory');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (!includeOutOfOrder && r.status === 'out_of_order') return false;
      if (categoryFilter !== 'all' && String(r.roomType?._id || r.roomType || '') !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${r.roomNo} ${r.roomType?.name || ''} ${r.floor || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rooms, includeOutOfOrder, categoryFilter, search]);

  return (
    <AdminLayout title="In-Room Dining QR Codes">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-accent">In-Room Dining Access</p>
            <h1 className="font-display mt-0.5 text-2xl sm:text-3xl font-semibold">Room QR Code Generator</h1>
            <p className="text-sm text-muted-foreground">
              Generate tent cards and scannable QR codes linking guests straight to{' '}
              <span className="font-mono text-foreground">/order?room=…</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/rooms">
                <BedDouble className="h-4 w-4" />
                Manage Rooms
              </Link>
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={!filteredRooms.length}
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" />
              Print Visible Cards ({filteredRooms.length})
            </Button>
          </div>
        </div>

        {/* Settings & Filters */}
        <Card className="print:hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <QrCode className="h-4 w-4 text-accent" />
              QR Link &amp; Tent Card Settings
            </CardTitle>
            <CardDescription>
              Customize the public portal domain and guest instructions embedded in every room&apos;s QR card.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="qr-base-url">Portal Base URL</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="qr-base-url"
                      className="pl-9 font-mono text-xs"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="https://oasisresort.pk"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => setBaseUrl(window.location.origin)}
                    title="Reset to current site URL"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Current Host
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <Label htmlFor="qr-tagline">Card Instruction Line</Label>
                <Input
                  id="qr-tagline"
                  value={tagline}
                  maxLength={90}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Scan to browse our menu & order directly to your hut"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div className="flex w-full sm:w-auto flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
                <div className="relative w-full sm:w-52">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="h-9 pl-8 text-xs"
                    placeholder="Search hut / room #…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="h-9 w-full sm:w-48 text-xs">
                    <SelectValue placeholder="All Room Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Room Categories</SelectItem>
                    {roomTypes.map((rt) => (
                      <SelectItem key={rt._id} value={String(rt._id)}>
                        {rt.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <Switch checked={includeOutOfOrder} onCheckedChange={setIncludeOutOfOrder} />
                Include Out-of-Order Rooms
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Custom / Quick Generator */}
        <Card className="print:hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" />
              Quick Custom Hut / Suite QR
            </CardTitle>
            <CardDescription>
              Generate an instant In-Room Dining QR code for a temporary suite, tent, or upcoming hut number.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 lg:grid-cols-[1fr_280px] items-start">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="custom-room-no">Hut / Room Number</Label>
                  <Input
                    id="custom-room-no"
                    value={customRoomNo}
                    onChange={(e) => setCustomRoomNo(e.target.value)}
                    placeholder="e.g. 120 or Dune-1"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="custom-room-type">Display Label (optional)</Label>
                  <Input
                    id="custom-room-type"
                    value={customRoomType}
                    onChange={(e) => setCustomRoomType(e.target.value)}
                    placeholder="e.g. Stargazer Suite"
                  />
                </div>
                <p className="sm:col-span-2 text-xs text-muted-foreground">
                  Guests who scan this card will open{' '}
                  <span className="font-mono text-foreground">
                    /order?room={customRoomNo.trim() || '120'}
                  </span>{' '}
                  and authenticate using the phone number on their stay.
                </p>
              </div>

              {customRoomNo.trim() ? (
                <RoomQrPreviewCard
                  room={{ roomNo: customRoomNo.trim(), roomTypeName: customRoomType.trim() || undefined }}
                  baseUrl={baseUrl}
                  hotelName={hotelName}
                  tagline={tagline}
                  compact
                />
              ) : (
                <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Enter a room or hut number on the left to preview and download its QR card.
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* All Rooms QR Grid */}
        {loading && rooms.length === 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-96 animate-pulse rounded-xl border border-border bg-muted/40" />
            ))}
          </div>
        ) : filteredRooms.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              No rooms match your current filters.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 print:grid-cols-2 print:gap-4">
            {filteredRooms.map((room) => (
              <RoomQrPreviewCard
                key={room._id || room.roomNo}
                room={{
                  roomNo: room.roomNo,
                  roomTypeName: room.roomType?.name,
                  floor: room.floor,
                  status: room.status,
                }}
                baseUrl={baseUrl}
                hotelName={hotelName}
                tagline={tagline}
              />
            ))}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
