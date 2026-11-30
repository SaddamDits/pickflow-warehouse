import {
  ArrowRight, BarChart3, Boxes, CalendarCheck, Check, CloudOff, Database, Fingerprint, LayoutDashboard, Lock, MapPinned,
  ScanLine, ShieldCheck, Snowflake, Tablet, Truck, Users, Wifi,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import Reveal from './Reveal';
import SiteHeader from './SiteHeader';

const FEATURES = [
  { icon: ScanLine, tone: 'green', title: 'Paperless iPad picking', text: 'Big buttons, barcode scanning and carton steppers. Pickers see the location, product, quantity and customer split at a glance.' },
  { icon: CalendarCheck, tone: 'orange', title: 'Use-by dates, enforced', text: 'Customers that need UBD are flagged. Batches are captured per line, and an order can’t be finished until every date is in.' },
  { icon: LayoutDashboard, tone: 'berry', title: 'Live management board', text: 'Orders waiting, in progress, awaiting check and with discrepancies. Allocate, reassign and prioritise in one click.' },
  { icon: Database, tone: 'blue', title: 'ERP stays in charge', text: 'Orders, stock, locations and runs flow in. Picks, statuses, shortages and substitutions flow back, with no duplicates.' },
  { icon: BarChart3, tone: 'green', title: 'Productivity that’s fair', text: 'Cartons per active hour against zone benchmarks, time per order, gaps between tasks. Export to Excel or PDF.' },
  { icon: CloudOff, tone: 'orange', title: 'Works in the freezer', text: 'No Wi-Fi? Picking carries on. Every scan is queued on the iPad and synced exactly once when the signal returns.' },
];

const ZONES = [
  { img: '/images/chiller.jpg', name: 'Freezer', temp: '−18 °C' },
  { img: '/images/salad.jpg', name: 'Chiller', temp: '0–4 °C' },
  { img: '/images/dairy.jpg', name: 'Dairy', temp: '2–5 °C' },
  { img: '/images/grocery-aisle.jpg', name: 'Dry goods', temp: 'Ambient' },
  { img: '/images/bakery.jpg', name: 'Bakery', temp: 'Ambient' },
  { img: '/images/trolley.jpg', name: 'General', temp: 'Ambient' },
];

const STEPS = [
  { icon: Database, title: 'Orders arrive from the ERP', text: 'Customer orders, products, stock and delivery runs are pulled automatically every few seconds.' },
  { icon: Users, title: 'Work is allocated', text: 'Tasks are built by order, delivery run or zone, and given to pickers in a logical walk sequence.' },
  { icon: ScanLine, title: 'Picked on the iPad', text: 'Scan, confirm cartons, capture use-by dates and flag issues. Every pick is timestamped against the picker.' },
  { icon: Truck, title: 'Checked, synced, dispatched', text: 'Supervisors check the order, the ERP is updated with actual quantities, and the truck leaves on time.' },
];

const METHODS = [
  { img: '/images/trolley.jpg', title: 'By customer order', text: 'One order at a time, ambient → chilled → frozen so cold goods spend the least time out.' },
  { img: '/images/warehouse-floor.jpg', title: 'By delivery run', text: 'Every order on Run 1 – North in one walk, with a per-customer split at each pick face.' },
  { img: '/images/warehouse-aisle.jpg', title: 'By warehouse zone', text: 'Pickers stay in the freezer, chiller or dry goods and pick for many orders. Least walking.' },
];

const ROLES = [
  { icon: Tablet, name: 'Picker', tone: 'green', href: '/picker/login', cta: 'Open picker app', items: ['Assigned tasks', 'Picking & scanning', 'Flag discrepancies', 'Use-by date entry'] },
  { icon: LayoutDashboard, name: 'Supervisor', tone: 'orange', href: '/admin/login', cta: 'Open admin panel', items: ['Allocate & reassign tasks', 'Monitor live progress', 'Review discrepancies', 'View productivity'] },
  { icon: ShieldCheck, name: 'Admin', tone: 'berry', href: '/admin/login', cta: 'Open admin panel', items: ['Full reporting & exports', 'Picking method & settings', 'Warehouse locations', 'Users, roles & permissions'] },
];

function PhoneMock() {
  return (
    <div className="mock-phone" aria-hidden>
      <div className="mock-notch" />
      <div className="mock-screen">
        <div className="mock-bar"><span>Priya S.</span><span className="mock-online"><Wifi className="icon" /> Online</span></div>
        <div className="mock-zone">● Freezer · Line 7 of 8</div>
        <div className="mock-loc">FZ-02-B1</div>
        <div className="mock-prod">Chicken Breast Fillets 5kg</div>
        <div className="mock-qty"><b>4</b> CTN required</div>
        <div className="mock-scan"><Check className="icon" /> Barcode matched</div>
        <div className="mock-ubd">Use-by 2026-12-14 × 4 ✓</div>
        <div className="mock-btns"><span>⚑ Flag</span><span>Confirm 4 CTN</span></div>
      </div>
    </div>
  );
}

function BoardMock() {
  const bars = [62, 88, 45, 100, 74];
  return (
    <div className="mock-board" aria-hidden>
      <div className="mock-board-h"><strong>Today</strong><span>Live</span></div>
      <div className="mock-kpis">
        <div><small>In progress</small><b>16</b></div>
        <div><small>Awaiting check</small><b>3</b></div>
        <div><small>CTN/hr</small><b>41.8</b></div>
      </div>
      <div className="mock-bars">
        {bars.map((b, i) => <span key={i} style={{ height: `${b}%` }} />)}
      </div>
    </div>
  );
}

export default function MarketingPage() {
  return (
    <div className="site">
      <SiteHeader />

      {/* Hero */}
      <section className="hero-x">
        <Image className="hero-bg" src="/images/produce-market.jpg" alt="" fill priority sizes="100vw" />
        <div className="site-wrap hero-grid">
          <div className="hero-copy">
            <span className="eyebrow"><Snowflake className="icon" /> Built for fresh &amp; frozen food distribution</span>
            <h1>Every carton picked right. <span className="grad-text">Fresh to the door.</span></h1>
            <p>
              PickFlow replaces paper pick sheets with a fast iPad app for your pickers and a live control room for
              your managers, connected to the ERP you already run.
            </p>
            <div className="doors">
              <Link href="/admin/login" className="door door-admin">
                <span className="door-ico"><LayoutDashboard className="icon" /></span>
                <span className="door-txt">
                  <strong>Admin panel</strong>
                  <small>Dashboards, ERP sync, reports, users</small>
                </span>
                <ArrowRight className="icon door-arrow" />
              </Link>
              <Link href="/picker/login" className="door door-picker">
                <span className="door-ico"><Tablet className="icon" /></span>
                <span className="door-txt">
                  <strong>Picker app</strong>
                  <small>iPad &amp; phone picking with PIN sign-in</small>
                </span>
                <ArrowRight className="icon door-arrow" />
              </Link>
            </div>
          </div>
          <div className="hero-visual">
            <BoardMock />
            <PhoneMock />
            <span className="float-chip c1"><CalendarCheck className="icon" /> UBD captured</span>
            <span className="float-chip c2"><Database className="icon" /> Synced to ERP</span>
            <span className="float-chip c3"><Lock className="icon" /> 0 duplicate picks</span>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="site-wrap stats-strip">
        {[
          ['1,124', 'cartons picked a day'],
          ['42', 'CTN/hr top picker'],
          ['100%', 'use-by dates captured'],
          ['< 10 s', 'from scan to ERP'],
        ].map(([n, l]) => (
          <div key={l}><strong>{n}</strong><span>{l}</span></div>
        ))}
      </section>

      {/* Features */}
      <section id="features" className="site-section site-wrap">
        <Reveal>
          <div className="section-head">
            <span className="eyebrow dark">Everything in one flow</span>
            <h2>From ERP order to loaded truck, without a sheet of paper.</h2>
          </div>
        </Reveal>
        <div className="feature-grid">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 60}>
              <article className={`feature t-${f.tone}`}>
                <span className="feature-ico"><f.icon className="icon" /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Zones */}
      <section className="zones-band">
        <div className="site-wrap">
          <Reveal>
            <div className="section-head">
              <span className="eyebrow dark">Six zones, one route</span>
              <h2>Picks sequenced so cold goods stay cold.</h2>
            </div>
          </Reveal>
          <div className="zone-cards">
            {ZONES.map((z, i) => (
              <Reveal key={z.name} delay={i * 50}>
                <div className="zone-card">
                  <Image src={z.img} alt="" fill sizes="(max-width: 700px) 50vw, 200px" />
                  <span><strong>{z.name}</strong><small>{z.temp}</small></span>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="site-section site-wrap">
        <Reveal>
          <div className="section-head">
            <span className="eyebrow dark">How it works</span>
            <h2>Four steps, all in real time.</h2>
          </div>
        </Reveal>
        <ol className="how-steps">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 80}>
              <li>
                <span className="how-num">{i + 1}</span>
                <s.icon className="icon how-ico" />
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* Methods */}
      <section id="methods" className="site-section site-wrap">
        <Reveal>
          <div className="section-head">
            <span className="eyebrow dark">Three picking methods</span>
            <h2>Management chooses. PickFlow builds the route.</h2>
          </div>
        </Reveal>
        <div className="method-grid">
          {METHODS.map((m, i) => (
            <Reveal key={m.title} delay={i * 70}>
              <article className="method-x">
                <div className="method-img"><Image src={m.img} alt="" fill sizes="(max-width: 900px) 100vw, 400px" /></div>
                <div className="method-body">
                  <MapPinned className="icon" />
                  <h3>{m.title}</h3>
                  <p>{m.text}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Offline */}
      <section id="offline" className="offline-band">
        <div className="site-wrap offline-grid">
          <Reveal>
            <div className="stack">
              <span className="eyebrow"><CloudOff className="icon" /> Patchy Wi-Fi? No problem.</span>
              <h2>Keeps picking in the freezer. Never picks twice.</h2>
              <ul className="offline-list">
                <li><Fingerprint className="icon" /> Every scan and pick gets a unique ID and is saved on the iPad first.</li>
                <li><Wifi className="icon" /> Back in range, the queue syncs in order, and the server ignores anything it’s already seen.</li>
                <li><Lock className="icon" /> A task is locked to one iPad, so two pickers can’t pick the same lines.</li>
                <li><ShieldCheck className="icon" /> Any clash goes to a supervisor, never silently merged.</li>
              </ul>
            </div>
          </Reveal>
          <Reveal delay={120}>
            <div className="outbox-mock" aria-hidden>
              <div className="outbox-h"><CloudOff className="icon" /> iPad-07 · No signal</div>
              {['Scan · Garden Peas 2kg', 'Pick 3 CTN · FZ-01-A2', 'Use-by 2026-12-09 × 3', 'Pick 4 CTN · FZ-02-B1'].map((t, i) => (
                <div key={t} className="outbox-row" style={{ animationDelay: `${i * 0.6}s` }}>
                  <span>⏳ {t}</span><span className="ok">✓ synced</span>
                </div>
              ))}
              <div className="outbox-foot">4 synced · 0 duplicates</div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Roles */}
      <section id="roles" className="site-section site-wrap">
        <Reveal>
          <div className="section-head">
            <span className="eyebrow dark">Built for every role</span>
            <h2>The right screen for the right person.</h2>
          </div>
        </Reveal>
        <div className="role-grid">
          {ROLES.map((r, i) => (
            <Reveal key={r.name} delay={i * 70}>
              <article className={`role-x t-${r.tone}`}>
                <span className="feature-ico"><r.icon className="icon" /></span>
                <h3>{r.name}</h3>
                <ul>{r.items.map((x) => <li key={x}><Check className="icon" /> {x}</li>)}</ul>
                <Link href={r.href} className="btn block">{r.cta} <ArrowRight className="icon" /></Link>
              </article>
            </Reveal>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="site-wrap">
        <Reveal>
          <div className="cta-x">
            <Image src="/images/market-stall.jpg" alt="" fill sizes="100vw" />
            <div className="cta-in">
              <Boxes className="icon" style={{ width: 40, height: 40 }} />
              <h2>Ready when your first truck is.</h2>
              <p>Choose where you’re heading.</p>
              <div className="row" style={{ justifyContent: 'center' }}>
                <Link href="/admin/login" className="btn primary touch"><LayoutDashboard className="icon" /> Admin panel</Link>
                <Link href="/picker/login" className="btn touch ghost-light"><Tablet className="icon" /> Picker app</Link>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      <footer className="site-footer">
        <div className="site-wrap footer-in">
          <span className="brand">
            <span className="brand-mark" aria-hidden>P</span>
            <span className="brand-name">PickFlow</span>
          </span>
          <nav className="row" aria-label="Footer">
            <a href="#features">Features</a>
            <a href="#methods">Picking methods</a>
            <a href="#offline">Offline</a>
            <Link href="/admin/login">Admin panel</Link>
            <Link href="/picker/login">Picker app</Link>
          </nav>
          <small className="muted">© 2026 PickFlow · Warehouse picking for food distribution</small>
        </div>
      </footer>
    </div>
  );
}
