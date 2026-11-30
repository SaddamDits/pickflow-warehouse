'use client';

import { ArrowLeft, ArrowRight, Delete, IdCard, LayoutDashboard, Lock, ScanLine, Truck, Wifi, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import Splash from '@/components/shell/Splash';
import ThemeToggle from '@/components/shell/ThemeToggle';
import { COMPANY, RUN_INFO, RUNS } from '@/lib/data';
import { useHydrated, useNow } from '@/lib/hooks';
import { initials } from '@/lib/logic';
import { useStore } from '@/lib/store';
import type { RunCode } from '@/lib/types';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Picker sign-in for shared iPads: employee ID (typed or scanned from the badge), then a 4-digit PIN.
 * Names aren't listed, so the screen works for any crew size and doesn't expose the staff list.
 */
export default function PickerLogin() {
  const hydrated = useHydrated();
  const router = useRouter();
  const user = useStore((s) => s.user);
  const users = useStore((s) => s.users);
  const recent = useStore((s) => s.recent);
  const deviceId = useStore((s) => s.deviceId);
  const offline = useStore((s) => s.offline);
  const lockedUntil = useStore((s) => s.lockedUntil);
  const { findPicker, badgeLogin } = useStore.getState();
  const now = useNow(1000);
  const [step, setStep] = useState<'id' | 'pin'>('id');
  const [badge, setBadge] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const locked = !!now && lockedUntil > now;

  useEffect(() => {
    if (hydrated && user) router.replace('/picker');
  }, [hydrated, user, router]);

  const toPin = useCallback(
    (id: string) => {
      const r = findPicker(id);
      if (!r.ok) return setError(r.error);
      setBadge(id);
      setName(r.name);
      setPin('');
      setError('');
      setStep('pin');
    },
    [findPicker],
  );

  const pressPin = useCallback(
    (d: string) => {
      if (locked || pin.length >= 4) return;
      const next = pin + d;
      setPin(next);
      if (next.length === 4) {
        setTimeout(() => {
          const r = badgeLogin(badge, next);
          if (r.ok) router.replace('/picker');
          else {
            setError(r.error);
            setPin('');
          }
        }, 120);
      }
    },
    [pin, badge, badgeLogin, locked, router],
  );

  // Physical keyboards and USB/Bluetooth badge scanners type digits and press Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (step !== 'pin') return;
      if (/^\d$/.test(e.key)) pressPin(e.key);
      else if (e.key === 'Backspace') setPin((p) => p.slice(0, -1));
      else if (e.key === 'Escape') setStep('id');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, pressPin]);

  if (!hydrated) return <Splash />;
  const recentUsers = recent.map((b) => users.find((u) => u.badge === b)).filter((u) => u && u.active) as typeof users;
  const press = (d: string) => (step === 'id' ? (setBadge((b) => (b + d).slice(0, 8)), setError('')) : pressPin(d));
  const back = () => (step === 'id' ? setBadge((b) => b.slice(0, -1)) : setPin((p) => p.slice(0, -1)));

  return (
    <div className="pl">
      <aside className="pl-side">
        <div className="pl-brand">
          <Link href="/" className="pl-back" aria-label="Back to PickFlow home"><ArrowLeft className="icon" /></Link>
          <span className="brand-mark" aria-hidden>P</span>
          <span>
            <strong>PickFlow</strong>
            <small>Picker app</small>
          </span>
        </div>
        <div className="pl-intro">
          <h1>Start your shift</h1>
          <p>Sign in with your employee ID and PIN. Your tasks, progress and picks are recorded against you.</p>
        </div>
        <dl className="pl-facts">
          <div><dt>Time</dt><dd className="num">{now ? new Date(now).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }) : '—'}</dd></div>
          <div><dt>Date</dt><dd>{now ? new Date(now).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' }) : '—'}</dd></div>
          <div><dt>Device</dt><dd>{deviceId}</dd></div>
          <div><dt>Network</dt><dd className={offline ? 'warn' : 'ok'}>{offline ? <WifiOff className="icon" /> : <Wifi className="icon" />} {offline ? 'Offline' : 'Online'}</dd></div>
        </dl>
        <div className="pl-trucks">
          <h2><Truck className="icon" /> Departures today</h2>
          {(Object.keys(RUNS) as RunCode[]).map((r) => (
            <div key={r}>
              <span>{RUNS[r]}</span>
              <span className="muted">{RUN_INFO[r].dock}</span>
              <strong className="num">{RUN_INFO[r].departs}</strong>
            </div>
          ))}
        </div>
        <div className="pl-foot">
          <span>{COMPANY} · Main warehouse</span>
          <Link href="/admin/login"><LayoutDashboard className="icon" /> Admin panel</Link>
        </div>
      </aside>

      <main className="pl-main">
        <div className="pl-top"><ThemeToggle /></div>
        <div className="pl-card">
          <ol className="pl-steps" aria-label="Sign-in steps">
            <li className={step === 'id' ? 'on' : 'done'}><span>1</span> Employee ID</li>
            <li className={step === 'pin' ? 'on' : ''}><span>2</span> PIN</li>
          </ol>

          {step === 'id' ? (
            <form
              className="pl-form"
              onSubmit={(e) => {
                e.preventDefault();
                toPin(badge);
              }}
            >
              <div>
                <h2>Employee ID</h2>
                <p className="muted">Type your ID or scan the barcode on your badge.</p>
              </div>
              <label className="pl-input">
                <IdCard className="icon" />
                <input
                  autoFocus
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="e.g. 1001"
                  value={badge}
                  onChange={(e) => {
                    setBadge(e.target.value.replace(/\D/g, '').slice(0, 8));
                    setError('');
                  }}
                  aria-label="Employee ID"
                  aria-invalid={!!error}
                />
                <ScanLine className="icon pl-scan" aria-hidden />
              </label>
              {error && <div className="pl-error" role="alert">{error}</div>}
              {recentUsers.length > 0 && (
                <div className="pl-recent">
                  <span className="muted small">Recent on this iPad</span>
                  <div>
                    {recentUsers.map((u) => (
                      <button key={u.badge} type="button" onClick={() => toPin(u.badge)}>
                        <span className="pl-av">{initials(u.name)}</span>
                        <span><strong>{u.name}</strong><small>ID {u.badge}</small></span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Keypad onKey={press} onBack={back} onClear={() => setBadge('')} />
              <button type="submit" className="btn primary touch block" disabled={!badge}>
                Continue <ArrowRight className="icon" />
              </button>
            </form>
          ) : (
            <div className="pl-form">
              <div className="pl-who">
                <span className="pl-av lg">{initials(name)}</span>
                <span>
                  <strong>{name}</strong>
                  <small>ID {badge}</small>
                </span>
                <button type="button" className="btn sm ghost" onClick={() => { setStep('id'); setError(''); setPin(''); }}>Not you?</button>
              </div>
              <div>
                <h2>Enter your PIN</h2>
                <p className="muted">4 digits</p>
              </div>
              <div className={`pl-dots ${error ? 'err' : ''}`} aria-label={`${pin.length} of 4 digits entered`}>
                {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
              </div>
              {locked ? (
                <div className="pl-error" role="alert"><Lock className="icon" style={{ width: 15, verticalAlign: -2 }} /> Locked after too many attempts. Try again in {Math.ceil((lockedUntil - (now ?? 0)) / 1000)} s.</div>
              ) : (
                error && <div className="pl-error" role="alert">{error}</div>
              )}
              <Keypad onKey={press} onBack={back} onClear={() => setPin('')} disabled={locked} />
              <p className="small muted">Forgot your PIN? Ask your supervisor to reset it.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Keypad({ onKey, onBack, onClear, disabled }: { onKey: (d: string) => void; onBack: () => void; onClear: () => void; disabled?: boolean }) {
  return (
    <div className="pl-pad" role="group" aria-label="Keypad">
      {KEYS.map((k) => (
        <button key={k} type="button" onClick={() => onKey(k)} disabled={disabled}>{k}</button>
      ))}
      <button type="button" className="fn" onClick={onClear} disabled={disabled}>Clear</button>
      <button type="button" onClick={() => onKey('0')} disabled={disabled}>0</button>
      <button type="button" className="fn" onClick={onBack} disabled={disabled} aria-label="Delete last digit"><Delete className="icon" /></button>
    </div>
  );
}
