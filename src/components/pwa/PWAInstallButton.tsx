import React, { useState } from 'react';
import { Download, Share, Smartphone } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sheet';
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={async () => {
          onAction?.();
          await install();
        }}
        className={
          variant === 'sheet'
            ? 'w-full justify-center'
            : 'hidden md:inline-flex whitespace-nowrap border-accent/40 text-foreground hover:bg-accent/10'
        }
      >
        <Download className="h-3.5 w-3.5 text-accent" />
        Install App
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'sheet'
              ? 'w-full justify-center'
              : 'hidden sm:inline-flex whitespace-nowrap border-accent/40 text-foreground hover:bg-accent/10'
          }
        >
          <Smartphone className="h-3.5 w-3.5 text-accent" />
          {variant === 'sheet' ? 'Install Oasis App (iOS)' : 'Install App'}
        </Button>

        <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">
                Install Oasis Skardu on iPhone / iPad
              </DialogTitle>
              <DialogDescription>
                Keep the dining menu and your room status ready even when Katpana cellular coverage drops.
              </DialogDescription>
            </DialogHeader>
            <ol className="space-y-3 text-sm text-foreground">
              <li className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/40 p-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">
                  1
                </span>
                <span>
                  Tap the <Share className="mx-0.5 inline h-4 w-4 align-text-bottom text-accent" /> <strong>Share</strong> button in the Safari toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary/40 p-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">
                  2
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>.
                </span>
              </li>
            </ol>
            <Button
              type="button"
              variant="accent"
              className="w-full"
              onClick={() => {
                setShowIOSGuide(false);
                onAction?.();
              }}
            >
              Got it
            </Button>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
};
