import { CORRIDOR_Y, CUSTOMERS, DOCK, PERIODS, PRODUCTS, REPORT_BASE, ZONE_LAYOUT, ZONE_TOTALS } from './data';
import type { BoardStatus, BoardTask, Customer, ErpStatus, PickEvent, PickLine, PickTask, UbdBatch, ZoneCode } from './types';

type Customers = Record<string, Customer>;

/** UBD is required when the product is perishable AND any customer on the line requires UBD. */
export const needsUbd = (l: PickLine, customers: Customers = CUSTOMERS) =>
  PRODUCTS[l.code].ubd && l.split.some((s) => customers[s.customer]?.ubdRequired);

export const ubdSum = (l: PickLine) => l.ubd.reduce((a, b) => a + (Number(b.qty) || 0), 0);

/** Cartons the UBD batches must cover: the picked quantity once confirmed, otherwise the stepper value. */
export const ubdTarget = (l: PickLine) => (l.done ? l.picked ?? 0 : l.qty);

/** A line's UBD is complete when every picked carton is covered by dated batches. Lines picked at 0 need none. */
export const ubdOk = (l: PickLine, customers: Customers = CUSTOMERS) =>
  !needsUbd(l, customers) ||
  !l.done ||
  l.picked === 0 ||
  (ubdSum(l) === l.picked && l.ubd.every((b) => !!b.date));

export const elapsed = (t: PickTask, now = Date.now()) =>
  t.elapsed + (t.status === 'active' ? now - t.activeSince : 0);

export const taskPicked = (t: PickTask) => t.lines.reduce((a, l) => a + (l.done ? l.picked ?? 0 : 0), 0);
export const taskRequired = (t: PickTask) => t.lines.reduce((a, l) => a + l.req, 0);
export const linesDone = (t: PickTask) => t.lines.filter((l) => l.done).length;
export const taskNeedsUbd = (t: PickTask, customers: Customers = CUSTOMERS) =>
  t.lines.some((l) => needsUbd(l, customers));

/** A line with an issue the supervisor needs to look at. */
export const lineHasIssue = (l: PickLine) => l.flags.length > 0 || (l.done && (l.picked ?? 0) < l.req);

/** Reasons the Finish button is disabled. Empty array = can finish. */
export const finishBlockers = (t: PickTask, customers: Customers = CUSTOMERS): string[] => {
  const out: string[] = [];
  const open = t.lines.length - linesDone(t);
  if (open) out.push(`${open} line${open > 1 ? 's' : ''} still to pick`);
  const miss = t.lines.filter((l) => !ubdOk(l, customers)).length;
  if (miss) out.push(`${miss} line${miss > 1 ? 's' : ''} missing use-by dates`);
  return out;
};

/** Index of the next unfinished line after `from`, wrapping around. -1 when all are done. */
export const nextOpenLine = (t: PickTask, from = t.idx) => {
  const n = t.lines.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!t.lines[i].done) return i;
  }
  return -1;
};

/** Map a live picker task onto the supervisor board status. */
export const boardStatus = (t: PickTask): BoardStatus =>
  t.status === 'assigned'
    ? 'waiting'
    : t.status === 'active'
      ? 'in_progress'
      : t.status === 'paused'
        ? 'paused'
        : t.checked
          ? 'completed'
          : t.lines.some((l) => l.flags.length || (l.picked ?? 0) < l.req)
            ? 'discrepancy'
            : 'awaiting_check';

/** Number of distinct customer orders in a task. */
export const taskOrders = (t: PickTask) => new Set(t.lines.flatMap((l) => l.split.map((s) => s.orderNo))).size;

/**
 * Team benchmark derived from the admin's zone benchmarks, weighted by where today's cartons came from:
 * total cartons ÷ the hours they would take if every zone ran exactly at its benchmark.
 */
export const teamBenchmark = (benchmarks: Record<ZoneCode, number>, zoneTotals: Record<ZoneCode, number> = ZONE_TOTALS) => {
  const zones = Object.keys(zoneTotals) as ZoneCode[];
  const cartons = zones.reduce((a, z) => a + zoneTotals[z], 0);
  const hours = zones.reduce((a, z) => a + (benchmarks[z] > 0 ? zoneTotals[z] / benchmarks[z] : 0), 0);
  return hours > 0 ? cartons / hours : 0;
};

/** Cartons per hour = cartons ÷ active hours (pauses excluded). */
export const cph = (cartons: number, activeMinutes: number) =>
  activeMinutes > 0 ? cartons / (activeMinutes / 60) : 0;

export const fmtDuration = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  return (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(x).padStart(2, '0');
};

export const fmtMinutes = (min: number) => `${Math.floor(min / 60)}h ${String(Math.round(min % 60)).padStart(2, '0')}m`;

export const initials = (n: string) =>
  n
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export interface ReportRow {
  name: string;
  cartons: number;
  orders: number;
  tasks: number;
  activeMin: number;
  gapMin: number;
  discrepancies: number;
  delta: number;
  cph: number;
  avgOrderMin: number; // average active minutes per order
}

/** Per-picker report rows for a period. Week/month scale today's figures with a small per-picker variation. */
export const reportRows = (period: keyof typeof PERIODS): ReportRow[] => {
  const { mult } = PERIODS[period];
  return REPORT_BASE.map(([name, cartons, orders, tasks, activeMin, gapMin, discrepancies, delta], i) => {
    const j = mult > 1 ? 1 + (((i * 7) % 5) - 2) * 0.012 : 1;
    const c = Math.round(cartons * mult * j);
    const a = Math.round(activeMin * mult);
    return {
      name,
      cartons: c,
      orders: Math.round(orders * mult * j),
      tasks: Math.round(tasks * mult * j),
      activeMin: a,
      gapMin,
      discrepancies: Math.round(discrepancies * mult),
      delta,
      cph: cph(c, a),
      avgOrderMin: a / Math.max(1, Math.round(orders * mult * j)),
    };
  }).sort((a, b) => b.cph - a.cph);
};

/** Today + `days` as yyyy-mm-dd (local time). */
export const isoDatePlus = (days: number, from = new Date()) => {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/* ---------- audit trail ---------- */

const d = (e: PickEvent) => (e.detail ?? {}) as Record<string, string | number | boolean | undefined>;
const prod = (code: unknown) => (typeof code === 'string' && PRODUCTS[code] ? PRODUCTS[code].name : String(code ?? ''));

export const EVENT_LABEL: Record<PickEvent['type'], string> = {
  login: 'Signed in',
  task_start: 'Task started',
  task_pause: 'Task paused',
  task_resume: 'Task resumed',
  task_finish: 'Task finished',
  scan_ok: 'Barcode matched',
  scan_mismatch: 'Wrong product scanned',
  pick: 'Line picked',
  flag: 'Issue flagged',
  ubd_entry: 'Use-by date entered',
  ubd_scan: 'Use-by label scanned',
  task_checked: 'Task checked',
  reassign: 'Task reassigned',
  priority: 'Priority changed',
  discrepancy_resolved: 'Discrepancy resolved',
  setting: 'Setting changed',
  erp_sync: 'ERP sync',
};

/** One-line human description of an audit event. */
export const describeEvent = (e: PickEvent): string => {
  const x = d(e);
  switch (e.type) {
    case 'login':
      return `iPad ${x.device ?? ''}`.trim();
    case 'pick':
      return `${prod(x.code)}: ${x.qty} of ${x.req} CTN${x.manual ? ' · manual confirm' : ' · scanned'}`;
    case 'scan_ok':
      return `${prod(x.code)} · ${x.barcode ?? ''}`;
    case 'scan_mismatch':
      return `Expected ${prod(x.expected)}, got ${prod(x.got)}`;
    case 'flag':
      return `${prod(x.code)}: ${x.reason}`;
    case 'ubd_entry':
    case 'ubd_scan':
      return `${prod(x.code)}: ${x.date}${x.qty ? ` · ${x.qty} CTN` : ''}`;
    default:
      return String(x.text ?? x.task ?? '');
  }
};

/* ---------- task locks (leases) ---------- */

export const LEASE_MS = 10 * 60_000;

/** Why a device may not change a task right now, or null if it may. */
export const leaseBlock = (t: PickTask, device: string, who: string, now: number): string | null => {
  if (t.assignee && t.assignee !== who) return `This task is allocated to ${t.assignee}.`;
  if (t.lease && t.lease.device !== device && t.lease.expiresAt > now)
    return `Already open on ${t.lease.device} (${t.lease.picker}). One task, one iPad.`;
  return null;
};

/* ---------- ERP status mapping ---------- */

export const ERP_STATUS_ORDER: ErpStatus[] = ['new', 'allocated', 'picking', 'picked', 'checked', 'dispatched'];
export const ERP_STATUS_LABEL: Record<ErpStatus, string> = {
  new: 'New', allocated: 'Allocated', picking: 'Picking', picked: 'Picked', checked: 'Checked', dispatched: 'Dispatched',
};
export const erpRank = (s: ErpStatus) => ERP_STATUS_ORDER.indexOf(s);

export const taskToErp = (t: PickTask): ErpStatus =>
  t.status === 'assigned' ? 'allocated' : t.status === 'done' ? (t.checked ? 'checked' : 'picked') : 'picking';

export const boardToErp = (b: BoardTask): ErpStatus =>
  b.status === 'waiting' ? 'allocated'
  : b.status === 'in_progress' || b.status === 'paused' ? 'picking'
  : b.status === 'completed' ? 'checked' : 'picked';

/** How many of a line's picked cartons go to each customer split (fills splits in order). */
export const splitPicked = (l: PickLine): number[] => {
  let left = l.picked ?? 0;
  return l.split.map((s) => {
    const n = Math.min(s.qty, left);
    left -= n;
    return n;
  });
};

/** Share a line's UBD batches across its splits, carton by carton. */
export const splitUbd = (batches: UbdBatch[], shares: number[]): UbdBatch[][] => {
  const pool = batches.map((b) => ({ ...b, qty: Number(b.qty) || 0 }));
  return shares.map((need) => {
    const out: UbdBatch[] = [];
    for (const b of pool) {
      if (need <= 0) break;
      const n = Math.min(need, b.qty);
      if (n > 0) {
        out.push({ date: b.date, qty: n });
        b.qty -= n;
        need -= n;
      }
    }
    return out;
  });
};

/* ---------- warehouse map ---------- */

/** Position of a location code like "FZ-02-B1" on the floor plan. */
export const locationXY = (code: string) => {
  const [zone, aisle, bay] = code.split('-');
  const z = ZONE_LAYOUT[zone as ZoneCode];
  if (!z) return { x: DOCK.x, y: DOCK.y };
  const a = Math.max(1, parseInt(aisle, 10) || 1);
  const aisles = zone === 'DG' ? 7 : 4;
  const col = ((a - 1) % aisles) + 0.5;
  const rowIdx = Math.max(0, (bay?.charCodeAt(0) ?? 65) - 65); // A, B, C
  return {
    x: Math.round(z.x + (col / aisles) * z.w),
    y: Math.round(z.y + 40 + (rowIdx + 0.5) * ((z.h - 60) / 3)),
  };
};

/** Walking route through the pick locations in order, via the main corridor, ending at the dock. */
export const routePoints = (codes: string[]) => {
  const pts: { x: number; y: number }[] = [{ ...DOCK }];
  let cur = { ...DOCK };
  for (const c of codes) {
    const p = locationXY(c);
    pts.push({ x: cur.x, y: CORRIDOR_Y }, { x: p.x, y: CORRIDOR_Y }, p);
    cur = p;
  }
  pts.push({ x: cur.x, y: CORRIDOR_Y }, { x: DOCK.x, y: CORRIDOR_Y }, { ...DOCK });
  return pts;
};

/** Approximate walking distance in metres (1 SVG unit ≈ 0.1 m). */
export const routeMetres = (codes: string[]) => {
  const p = routePoints(codes);
  let d = 0;
  for (let i = 1; i < p.length; i++) d += Math.abs(p[i].x - p[i - 1].x) + Math.abs(p[i].y - p[i - 1].y);
  return Math.round(d / 10);
};
