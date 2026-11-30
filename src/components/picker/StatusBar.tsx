'use client';

import { CloudUpload, LogOut, Wifi, WifiOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Chip } from '@/components/ui';
import { initials } from '@/lib/logic';
import { useStore } from '@/lib/store';

export default function StatusBar() {
  const user = useStore((s) => s.user);
  const offline = useStore((s) => s.offline);
  const queued = useStore((s) => s.outbox.length);
  const toggleWifi = useStore((s) => s.toggleWifi);
  const pickerLogout = useStore((s) => s.pickerLogout);
  const router = useRouter();
  if (!user) return null;
  return (
    <>
      <div className="statusbar">
        <span className="avatar" aria-hidden>{initials(user)}</span>
        <span className="who">{user}</span>
        <Chip tone="neutral">Picker</Chip>
        <span className="spacer" />
        <button
          type="button"
          className={`wifi ${offline ? 'off' : ''}`}
          onClick={toggleWifi}
          data-tip={offline ? "Reconnect and sync" : "Work offline"}
          aria-pressed={offline}
        >
          {offline ? <WifiOff className="icon" style={{ width: 16 }} /> : <Wifi className="icon" style={{ width: 16 }} />}
          {offline ? `Offline · ${queued} queued` : 'Online'}
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            pickerLogout();
            router.replace('/picker/login');
          }}
          aria-label="Log out"
        >
          <LogOut className="icon" /> <span className="hide-sm">Log out</span>
        </button>
      </div>
      {offline && (
        <div className="offline-banner" role="status">
          <CloudUpload className="icon" style={{ verticalAlign: -3, width: 16 }} /> No Wi-Fi · {queued} change{queued === 1 ? '' : 's'} saved on this iPad with unique IDs.
          Keep picking: they sync automatically when you’re back in range, and duplicates are ignored.
        </div>
      )}
    </>
  );
}
