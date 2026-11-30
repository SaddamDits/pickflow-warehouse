'use client';

import { useEffect, useState } from 'react';
import { useStore } from './store';

/**
 * Current time, refreshed every `ms`. Returns null on the server and on the first client
 * render so time-dependent text never causes a hydration mismatch.
 */
export function useNow(ms = 1000, enabled = true): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    if (!enabled) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms, enabled]);
  return now;
}

/** True once the saved demo state has been loaded from browser storage. */
export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => {
    const unsub = useStore.persist.onFinishHydration(() => setH(true));
    if (useStore.persist.hasHydrated()) setH(true);
    return unsub;
  }, []);
  return h;
}

/** Runs ERP pull + push every 10 s while auto-sync is on (stands in for the server's sync worker). */
export function useAutoSync() {
  const auto = useStore((s) => s.erp.autoSync);
  const offline = useStore((s) => s.offline);
  useEffect(() => {
    if (!auto || offline) return;
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      useStore.getState().erpPull(true);
      useStore.getState().erpPush(true);
    }, 10_000);
    return () => clearInterval(t);
  }, [auto, offline]);
}
