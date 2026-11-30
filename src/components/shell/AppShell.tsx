'use client';

import {
  BarChart3, Database, LayoutDashboard, LogOut, Menu, PlugZap, Route, ScrollText, Settings, Tablet, Users, Wifi, WifiOff,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { COMPANY } from '@/lib/data';
import { useAutoSync, useHydrated, useNow } from '@/lib/hooks';
import { initials } from '@/lib/logic';
import { useRole, useStore } from '@/lib/store';
import type { Permission } from '@/lib/types';
import Splash from './Splash';
import ThemeToggle from './ThemeToggle';

type Item = { href: string; label: string; icon: typeof Menu; perm?: Permission };
const NAV: { group: string; items: Item[] }[] = [
  { group: 'Overview', items: [
    { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' },
  ] },
  { group: 'Operations', items: [
    { href: '/picking', label: 'Picking methods', icon: Route, perm: 'dashboard.view' },
    { href: '/picker/login', label: 'Picker app', icon: Tablet, perm: 'tasks.pick' },
  ] },
  { group: 'ERP', items: [
    { href: '/erp', label: 'ERP orders & stock', icon: Database, perm: 'erp.view' },
    { href: '/integration', label: 'ERP integration', icon: PlugZap, perm: 'integration.manage' },
  ] },
  { group: 'Insights', items: [
    { href: '/reports', label: 'Productivity', icon: BarChart3, perm: 'reports.view' },
    { href: '/audit', label: 'Audit trail', icon: ScrollText, perm: 'audit.view' },
  ] },
  { group: 'System', items: [
    { href: '/sync', label: 'Sync & offline', icon: WifiOff, perm: 'sync.manage' },
    { href: '/users', label: 'Users & roles', icon: Users, perm: 'users.manage' },
    { href: '/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
  ] },
];
export const ALL_NAV = NAV.flatMap((g) => g.items);

export default function AppShell({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const session = useStore((s) => s.session);
  const router = useRouter();
  const path = usePathname();
  const role = useRole();
  const roles = useStore((s) => s.roles);
  const openDisc = useStore((s) => [...s.discrepancies, ...s.liveDiscrepancies].filter((d) => d.status === 'open').length);
  const lastSync = useStore((s) => s.lastSync);
  const auto = useStore((s) => s.erp.autoSync);
  const logout = useStore((s) => s.logout);
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  useAutoSync();

  useEffect(() => {
    if (hydrated && !session) router.replace('/admin/login');
  }, [hydrated, session, router]);
  useEffect(() => setOpen(false), [path]);

  if (!hydrated || !session) return <Splash />;
  const perms = (role && roles[role]) || [];
  const allowed = (i: Item) => !i.perm || perms.includes(i.perm);
  const current = ALL_NAV.find((i) => path.startsWith(i.href));
  const ago = now ? Math.max(0, Math.round((now - lastSync) / 1000)) : 0;

  return (
    <div className="shell">
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Main navigation">
        <Link href="/dashboard" className="brand">
          <span className="brand-mark" aria-hidden>P</span>
          <span>
            <span className="brand-name" style={{ display: 'block' }}>PickFlow</span>
            <span className="small muted">{COMPANY}</span>
          </span>
        </Link>
        {NAV.map((g) => {
          const items = g.items.filter(allowed);
          if (!items.length) return null;
          return (
            <nav className="side-group" key={g.group} aria-label={g.group}>
              <span>{g.group}</span>
              {items.map((i) => (
                <Link key={i.href} href={i.href} className="side-link" aria-current={path.startsWith(i.href) ? 'page' : undefined}>
                  <i.icon className="icon" aria-hidden />
                  {i.label}
                  {i.href === '/dashboard' && openDisc > 0 && <span className="badge" aria-label={`${openDisc} open discrepancies`}>{openDisc}</span>}
                </Link>
              ))}
            </nav>
          );
        })}
        <div className="side-foot">
          <span className="row" style={{ gap: 6 }}>
            <span className={`dot ${auto ? 'good' : 'warn'}`} /> ERP {auto ? 'auto-sync on' : 'manual sync'}
          </span>
          <span className="muted">Last sync {ago}s ago</span>
        </div>
      </aside>
      <div className={`scrim ${open ? 'open' : ''}`} onClick={() => setOpen(false)} aria-hidden />
      <div className="main">
        <header className="topbar">
          <button type="button" className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu className="icon" />
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="crumb hide-sm">{NAV.find((g) => g.items.includes(current!))?.group ?? 'PickFlow'}</div>
            <h1>{current?.label ?? 'PickFlow'}</h1>
          </div>
          <span className="spacer" />
          <span className="chip good hide-sm" data-tip="Dashboard connection to the PickFlow server">
            <Wifi className="icon" style={{ width: 14, height: 14 }} /> Live
          </span>
          <ThemeToggle />
          <div className="user-chip">
            <span className="avatar" aria-hidden>{initials(session.name)}</span>
            <span className="who">
              <strong>{session.name}</strong>
              <small>{role}</small>
            </span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 34, height: 34, border: 0 }}
              onClick={() => {
                logout();
                router.replace('/admin/login');
              }}
              aria-label="Sign out"
              data-tip="Sign out"
            >
              <LogOut className="icon" />
            </button>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
