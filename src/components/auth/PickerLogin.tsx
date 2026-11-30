'use client';

import { ArrowLeft, Delete, LayoutDashboard, Wifi, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Splash from '@/components/shell/Splash';
import { useHydrated, useNow } from '@/lib/hooks';
import { RUN_INFO, RUNS, ZONES, ZONE_TEMPS } from '@/lib/data';
import { initials } from '@/lib/logic';
import type { RunCode, ZoneCode } from '@/lib/types';
import { useStore } from '@/lib/store';

const RING = ['#51cf66', '#ff922b', '#f06595', '#4dabf7', '#fcc419', '#da77f2', '#3bc9db', '#ff6b6b'];

/** Shared-iPad kiosk sign-in for pickers: big tiles, big PIN pad, no typing. */
export default function PickerLogin() {
  const hydrated = useHydrated();
  const router = useRouter();
  const user = useStore((s) => s.user);
  const users = useStore((s) => s.users);
  const roles = useStore((s) => s.roles);
  const tasks = useStore((s) => s.tasks);
  const method = useStore((s) => s.method);
  const deviceId = useStore((s) => s.deviceId);
  const offline = useStore((s) => s.offline);
  const pinLogin = useStore((s) => s.pinLogin);
  const now = useNow(1000);
  const [who, setWho] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (hydrated && user) router.replace('/picker');
  }, [hydrated, user, router]);

  if (!hydrated) return <Splash />;
  const pickers = users.filter((u) => u.active && (roles[u.role] ?? []).includes('tasks.pick') && !(roles[u.role] ?? []).includes('dashboard.view'));
  const open = (name: string) => tasks.filter((t) => t.assignee === name && t.method === method && t.status !== 'done').length;

  const key = (d: string) => {
    if (!who || pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => {
        if (pinLogin(who, next)) router.replace('/picker');
        else {
          setShake(true);
          setPin('');
          setTimeout(() => setShake(false), 450);
        }
      }, 120);
    }
  };

  return (
    <div className="kiosk">
      <header className="kiosk-top">
        <Link href="/" className="kiosk-icon" aria-label="Back to PickFlow home"><ArrowLeft className="icon" /></Link>
        <span className="brand">
          <span className="brand-mark" aria-hidden>P</span>
          <span className="brand-name">PickFlow <span className="kiosk-tag">Picker</span></span>
        </span>
        <span className="spacer" />
        <span className={`kiosk-pill ${offline ? 'off' : ''}`}>
          {offline ? <WifiOff className="icon" /> : <Wifi className="icon" />} {deviceId}
        </span>
      </header>

      <div className="kiosk-clock" aria-live="off">
        <strong>{now ? new Date(now).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }) : ' '}</strong>
        <span>{now ? new Date(now).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : ' '}</span>
      </div>

      {!who ? (
        <section className="kiosk-body">
          <h1>Who’s picking?</h1>
          <p>Tap your name to start your shift.</p>
          <div className="kiosk-tiles">
            {pickers.map((u, i) => {
              const n = open(u.name);
              return (
                <button key={u.id} type="button" className="kiosk-tile" onClick={() => { setWho(u.name); setPin(''); }} style={{ ['--ring' as string]: RING[i % RING.length] }}>
                  <span className="kiosk-avatar">{initials(u.name)}</span>
                  <strong>{u.name}</strong>
                  <small>{n ? `${n} task${n === 1 ? '' : 's'} waiting` : 'No tasks yet'}</small>
                </button>
              );
            })}
          </div>
          <div className="kiosk-info">
            <div className="kiosk-card">
              <h3>Trucks today</h3>
              {(Object.keys(RUNS) as RunCode[]).map((r) => (
                <div className="krow" key={r}><span>{RUNS[r]}</span><small>{RUN_INFO[r].dock} · departs <strong style={{ color: '#fff' }}>{RUN_INFO[r].departs}</strong></small></div>
              ))}
            </div>
            <div className="kiosk-card">
              <h3>Zone temperatures</h3>
              {(Object.keys(ZONES) as ZoneCode[]).slice(0, 4).map((z) => (
                <div className="krow" key={z}><span>{ZONES[z].name}</span><span className="temp">{ZONE_TEMPS[z]}</span></div>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="kiosk-body">
          <span className="kiosk-avatar big" style={{ ['--ring' as string]: RING[pickers.findIndex((u) => u.name === who) % RING.length] }}>{initials(who)}</span>
          <h1>Hi {who.split(' ')[0]}</h1>
          <p>Enter your 4-digit PIN</p>
          <div className={`kiosk-dots ${shake ? 'shake' : ''}`} aria-label={`${pin.length} of 4 digits entered`}>
            {[0, 1, 2, 3].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}
          </div>
          <div className="kiosk-pad">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
              <button key={k} type="button" onClick={() => key(k)}>{k}</button>
            ))}
            <button type="button" className="txt" onClick={() => { setWho(null); setPin(''); }}>Back</button>
            <button type="button" onClick={() => key('0')}>0</button>
            <button type="button" className="txt" onClick={() => setPin(pin.slice(0, -1))} aria-label="Delete last digit"><Delete className="icon" /></button>
          </div>
        </section>
      )}

      <footer className="kiosk-foot">
        <Link href="/admin/login"><LayoutDashboard className="icon" style={{ width: 16, verticalAlign: -3 }} /> Supervisor or admin? Use the admin panel</Link>
      </footer>
    </div>
  );
}
