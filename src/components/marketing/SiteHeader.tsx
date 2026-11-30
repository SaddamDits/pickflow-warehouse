'use client';

import { LayoutDashboard, Menu, Tablet, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import ThemeToggle from '@/components/shell/ThemeToggle';

const LINKS = [
  ['#features', 'Features'],
  ['#how', 'How it works'],
  ['#methods', 'Picking methods'],
  ['#offline', 'Offline'],
  ['#roles', 'Roles'],
];

/** Transparent over the hero, solid once you scroll. */
export default function SiteHeader() {
  const [solid, setSolid] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 40);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header className={`site-header ${solid || open ? 'solid' : ''}`}>
      <div className="site-wrap site-header-in">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden>P</span>
          <span className="brand-name">PickFlow</span>
        </Link>
        <nav className={`site-nav ${open ? 'open' : ''}`} aria-label="Sections">
          {LINKS.map(([h, l]) => (
            <a key={h} href={h} onClick={() => setOpen(false)}>{l}</a>
          ))}
          <div className="site-nav-cta">
            <Link href="/picker/login" className="btn ghost-light"><Tablet className="icon" /> Picker app</Link>
            <Link href="/admin/login" className="btn primary"><LayoutDashboard className="icon" /> Admin panel</Link>
          </div>
        </nav>
        <div className="row" style={{ gap: 8 }}>
          <ThemeToggle className="icon-btn site-icon" />
          <button type="button" className="icon-btn site-icon site-burger" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
            {open ? <X className="icon" /> : <Menu className="icon" />}
          </button>
        </div>
      </div>
    </header>
  );
}
