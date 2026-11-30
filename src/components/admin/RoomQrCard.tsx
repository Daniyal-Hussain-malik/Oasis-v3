import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';

export interface RoomQrInfo {
  roomNo: string;
  roomTypeName?: string;
  floor?: string;
  status?: string;
}

export function buildRoomDiningUrl(baseUrl: string, roomNo: string): string {
  const cleanBase = String(baseUrl || window.location.origin).trim().replace(/\/+$/, '');
  return `${cleanBase}/order?room=${encodeURIComponent(String(roomNo).trim())}`;
}

function triggerDownload(href: string, filename: string) {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadRoomQrSvg({ roomNo, url }: { roomNo: string; url: string }) {
  const svg = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 512,
    color: { dark: '#0f1a2e', light: '#ffffff' },
  });
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  triggerDownload(objectUrl, `oasis-hut-${roomNo}-dining-qr.svg`);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function downloadRoomQrCardPng({
  roomNo,
  roomTypeName,
  url,
  hotelName = 'Oasis Resort Skardu',
  tagline = 'Scan to browse our menu & order directly to your hut',
}: {
  roomNo: string;
  roomTypeName?: string;
  url: string;
  hotelName?: string;
  tagline?: string;
}) {
  const width = 900;
  const height = 1180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Card background
  ctx.fillStyle = '#fdfaf5';
  ctx.fillRect(0, 0, width, height);

  // Subtle outer border
  ctx.strokeStyle = '#d6c8b2';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Top navy header band
  ctx.fillStyle = '#0f1a2e';
  ctx.fillRect(24, 24, width - 48, 220);

  // Gold accent stripe
  ctx.fillStyle = '#c68b3e';
  ctx.fillRect(24, 240, width - 48, 8);

  // Resort name
  ctx.fillStyle = '#c68b3e';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(hotelName.toUpperCase(), width / 2, 92);

  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 54px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('In-Room Dining', width / 2, 162);

  // Room badge text
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 24px "JetBrains Mono", monospace';
  const subtitle = roomTypeName ? `HUT ${roomNo} · ${roomTypeName.toUpperCase()}` : `HUT ${roomNo}`;
  ctx.fillText(subtitle, width / 2, 212);

  // QR Frame
  const qrBoxSize = 540;
  const qrX = (width - qrBoxSize) / 2;
  const qrY = 305;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX, qrY, qrBoxSize, qrBoxSize);
  ctx.strokeStyle = '#e5dccb';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrX, qrY, qrBoxSize, qrBoxSize);

  const qrDataUrl = await QRCode.toDataURL(url, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 500,
    color: { dark: '#0f1a2e', light: '#ffffff' },
  });

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, qrX + 20, qrY + 20, qrBoxSize - 40, qrBoxSize - 40);
      resolve();
    };
    img.onerror = () => reject(new Error('Failed to render QR image'));
    img.src = qrDataUrl;
  });

  // Instruction copy
  ctx.fillStyle = '#0f1a2e';
  ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Open your camera & scan', width / 2, 920);

  ctx.fillStyle = '#475569';
  ctx.font = '400 23px "Plus Jakarta Sans", system-ui, sans-serif';
  const words = tagline.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > width - 160) {
      lines.push(current);
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  lines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, width / 2, 968 + idx * 34);
  });

  // Bottom room pill & short URL
  ctx.fillStyle = '#f3ece0';
  ctx.fillRect(90, 1055, width - 180, 62);
  ctx.strokeStyle = '#d6c8b2';
  ctx.lineWidth = 2;
  ctx.strokeRect(90, 1055, width - 180, 62);

  ctx.fillStyle = '#0f1a2e';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const displayUrl = url.length > 52 ? `${url.slice(0, 49)}...` : url;
  ctx.fillText(displayUrl, width / 2, 1093);

  const pngUrl = canvas.toDataURL('image/png');
  triggerDownload(pngUrl, `oasis-hut-${roomNo}-dining-qr.png`);
}

export function RoomQrPreviewCard({
  room,
  baseUrl,
  hotelName = 'Oasis Resort Skardu',
  tagline = 'Scan to browse our menu & order directly to your hut',
  compact = false,
}: {
  room: RoomQrInfo;
  baseUrl: string;
  hotelName?: string;
  tagline?: string;
  compact?: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const url = buildRoomDiningUrl(baseUrl, room.roomNo);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 360,
      color: { dark: '#0f1a2e', light: '#ffffff' },
    })
      .then((dataUrl) => {
        if (active) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [url]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(`Copied Hut ${room.roomNo} dining link`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy link');
    }
  }

  async function handleDownloadPng() {
    setDownloading(true);
    try {
      await downloadRoomQrCardPng({
        roomNo: room.roomNo,
        roomTypeName: room.roomTypeName,
        url,
        hotelName,
        tagline,
      });
      toast.success(`Downloaded Hut ${room.roomNo} tent card PNG`);
    } catch (err: any) {
      toast.error(err.message || 'Could not generate PNG');
    } finally {
      setDownloading(false);
    }
  }

  async function handleDownloadSvg() {
    try {
      await downloadRoomQrSvg({ roomNo: room.roomNo, url });
      toast.success(`Downloaded Hut ${room.roomNo} QR SVG`);
    } catch (err: any) {
      toast.error(err.message || 'Could not generate SVG');
    }
  }

  return (
    <Card className="overflow-hidden border-border bg-card print:break-inside-avoid print:shadow-none">
      {/* Branded Header */}
      <div className="bg-[#0f1a2e] px-4 py-3.5 text-center text-white border-b-2 border-[#c68b3e]">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#e0b26b]">{hotelName}</p>
        <p className="font-display mt-0.5 text-xl font-semibold tracking-tight">In-Room Dining</p>
        <p className="mt-0.5 font-mono text-xs text-slate-300">
          HUT {room.roomNo}
          {room.roomTypeName ? ` · ${room.roomTypeName}` : ''}
        </p>
      </div>

      <CardContent className={compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}>
        {/* QR Image */}
        <div className="mx-auto flex w-fit items-center justify-center rounded-xl border border-border bg-white p-3 shadow-xs">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`In-Room Dining QR Code for Hut ${room.roomNo}`}
              className={compact ? 'h-44 w-44' : 'h-48 w-48'}
            />
          ) : (
            <div className="flex h-44 w-44 items-center justify-center text-muted-foreground">
              <QrCode className="h-8 w-8 animate-pulse" />
            </div>
          )}
        </div>

        {/* Guest Instructions */}
        <div className="text-center space-y-1">
          <p className="text-xs font-semibold text-foreground">Scan with your phone camera</p>
          <p className="text-[11px] leading-relaxed text-muted-foreground">{tagline}</p>
          <p className="truncate rounded-md bg-muted/60 px-2 py-1 font-mono text-[10px] text-muted-foreground" title={url}>
            /order?room={room.roomNo}
          </p>
        </div>

        {/* Staff Actions (hidden when printing) */}
        <div className="space-y-2 pt-1 print:hidden">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={downloading || !qrDataUrl}
              onClick={handleDownloadPng}
            >
              <Download className="h-3.5 w-3.5" />
              Card PNG
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={!qrDataUrl} onClick={handleDownloadSvg}>
              <Download className="h-3.5 w-3.5" />
              QR SVG
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={handleCopy}>
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a href={`/order?room=${encodeURIComponent(room.roomNo)}`} target="_blank" rel="noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                Test Portal
              </a>
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
