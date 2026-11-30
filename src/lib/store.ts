'use client';

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import {
  BENCHMARKS,
  CUSTOMERS,
  METHOD_LABEL,
  PERIODS,
  PRODUCTS,
  SEED_USERS,
  seedBoard,
  seedDiscrepancies,
  seedErpOrders,
  seedImported,
  seedLocations,
  seedTasks,
} from './data';
import {
  boardToErp,
  erpRank,
  finishBlockers,
  isoDatePlus,
  LEASE_MS,
  leaseBlock,
  needsUbd,
  nextOpenLine,
  splitPicked,
  splitUbd,
  taskToErp,
  ubdOk,
  ubdSum,
  ubdTarget,
} from './logic';
import { ADMIN_LOCKED, BUILT_IN_ROLES, DEFAULT_ROLES } from './permissions';
import type {
  AppUser,
  BoardStatus,
  BoardTask,
  Cmd,
  CmdKind,
  Conflict,
  Customer,
  Discrepancy,
  ErpOrder,
  IntegrationMethod,
  Permission,
  PickEvent,
  PickMethod,
  PickTask,
  Role,
  RunCode,
  Session,
  SyncLogEntry,
  WarehouseLocation,
  ZoneCode,
} from './types';

export type Screen = 'login' | 'tasks' | 'task' | 'summary';
export type PickerTab = 'pick' | 'map' | 'timeline' | 'log';
export type Period = keyof typeof PERIODS;
export type BoardFilter = 'all' | Exclude<BoardStatus, 'paused'>;
export type FlagReason = 'oos' | 'dmg' | 'short' | 'sub' | 'sup';

export const FLAG_LABEL: Record<FlagReason, string> = {
  oos: 'Out of stock',
  dmg: 'Damaged stock',
  short: 'Short',
  sub: 'Substitution needed',
  sup: 'Needs supervisor',
};

/* ================= State shape ================= */

interface Erp {
  orders: ErpOrder[];
  customers: Record<string, Customer>;
  stock: Record<string, number>;
  resent: string[]; // order messages the ERP sent twice (duplicates to be skipped)
  method: IntegrationMethod;
  config: Record<string, string>;
  autoSync: boolean;
  lastPull: number;
  lastPush: number;
}

/** Shared across every tab (stands in for the server database). */
interface Shared {
  method: PickMethod;
  tasks: PickTask[];
  board: Record<string, BoardTask>;
  boardOrder: string[];
  urgent: Record<string, boolean>;
  discrepancies: Discrepancy[];
  liveDiscrepancies: Discrepancy[];
  lastSync: number;
  customers: Record<string, Customer>; // PickFlow's copy, pulled from the ERP
  benchmarks: Record<ZoneCode, number>;
  events: PickEvent[];
  users: AppUser[];
  roles: Record<Role, Permission[]>;
  locations: WarehouseLocation[];
  stock: Record<string, number>; // PickFlow's view of stock (ERP stock minus unpushed picks)
  processedOps: string[]; // command IDs the server has applied (duplicate guard)
  imported: Record<string, number>; // ERP order number → version imported
  pushed: Record<string, number>; // `${taskId}:${code}` → cartons already pushed to the ERP
  conflicts: Conflict[];
  syncLog: SyncLogEntry[];
  erp: Erp;
}

/** Per tab / device (sessionStorage). */
interface Device {
  session: Session | null;
  deviceId: string;
  offline: boolean;
  outbox: Cmd[];
  lastBatch: Cmd[];
  localTasks: Record<string, PickTask>;
  user: string | null; // picker signed in on this iPad
  recent: string[]; // employee IDs recently signed in on this iPad
  failed: number; // wrong PINs in a row on this iPad
  lockedUntil: number; // sign-in locked after too many wrong PINs
  screen: Screen;
  tab: PickerTab;
  taskId: string | null;
  sheetOpen: boolean;
  scanErr: boolean;
  badScan: string; // last barcode that didn't match
  period: Period;
  filter: BoardFilter;
}

type Data = Shared & Device & { toast: { msg: string; id: number } | null };

interface Actions {
  showToast(msg: string): void;
  clearToast(id: number): void;
  resetDemo(): void;
  // auth
  login(email: string, password: string): { ok: true; session: Session } | { ok: false; error: string };
  findPicker(badge: string): { ok: true; name: string } | { ok: false; error: string };
  badgeLogin(badge: string, pin: string): { ok: true } | { ok: false; error: string };
  logout(): void;
  // picker device
  pickerLogout(): void;
  setTab(t: PickerTab): void;
  goOffline(): void;
  goOnline(): void;
  toggleWifi(): void;
  replayLastBatch(): void;
  renewLease(): void;
  // picker task flow
  dispatch(kind: CmdKind, args?: Cmd['args']): boolean;
  openTask(id: string): void;
  backToTasks(): void;
  pause(): void;
  resume(): void;
  goto(i: number): void;
  next(): void;
  scan(): void;
  scanWrong(): void;
  scanBarcode(code: string): void;
  setQty(delta: number): void;
  confirm(): void;
  editLine(): void;
  ubdAdd(): void;
  ubdScan(): void;
  ubdSetDate(i: number, v: string): void;
  ubdQty(i: number, d: number): void;
  ubdRemove(i: number): void;
  openSheet(): void;
  closeSheet(): void;
  flag(reason: FlagReason): void;
  finish(): void;
  // supervisor
  setFilter(f: BoardFilter): void;
  moveUp(id: string): void;
  toggleUrgent(id: string): void;
  reassign(id: string, picker: string): void;
  checkTask(id: string): void;
  resolveDiscrepancy(id: string, mode: 'ok' | 'back'): void;
  releaseLease(taskId: string): void;
  simulateSecondDevice(taskId: string): void;
  // admin
  setMethod(m: PickMethod): void;
  setBenchmark(zone: ZoneCode, n: number): void;
  addUser(u: Omit<AppUser, 'id' | 'active' | 'badge'>): string | null;
  updateUser(id: string, patch: Partial<AppUser>): void;
  toggleUserActive(id: string): void;
  togglePermission(role: Role, perm: Permission): void;
  addRole(name: string, copyFrom: Role): boolean;
  deleteRole(name: Role): void;
  addLocation(code: string, zone: ZoneCode): boolean;
  toggleLocation(code: string): void;
  // ERP + integration
  erpPull(quiet?: boolean): void;
  erpPush(quiet?: boolean): void;
  setAutoSync(on: boolean): void;
  setIntegrationMethod(m: IntegrationMethod): void;
  setIntegrationConfig(key: string, v: string): void;
  testConnection(): void;
  erpCreateOrder(customer: string, run: RunCode, lines: [string, number][]): string;
  erpToggleCustomerUbd(code: string): void;
  erpResend(orderNo: string): void;
  erpSetStock(code: string, n: number): void;
  erpDispatch(orderNo: string): void;
  // reports
  setPeriod(p: Period): void;
}

export type PickState = Data & Actions;

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

const DEVICE_KEYS: (keyof Device)[] = [
  'session', 'deviceId', 'offline', 'outbox', 'lastBatch', 'localTasks', 'user', 'recent', 'failed', 'lockedUntil',
  'screen', 'tab', 'taskId', 'sheetOpen', 'scanErr', 'badScan', 'period', 'filter',
];

const initialShared = (): Shared => {
  const orders = seedErpOrders();
  return {
    method: 'order',
    tasks: seedTasks(),
    board: Object.fromEntries(seedBoard.map((b) => [b.id, { ...b }])),
    boardOrder: seedBoard.map((b) => b.id),
    urgent: {},
    discrepancies: seedDiscrepancies.map((d) => ({ ...d })),
    liveDiscrepancies: [],
    lastSync: Date.now() - 38000,
    customers: structuredClone(CUSTOMERS),
    benchmarks: { ...BENCHMARKS },
    events: seedEvents(),
    users: SEED_USERS.map((u) => ({ ...u })),
    roles: structuredClone(DEFAULT_ROLES),
    locations: seedLocations(),
    stock: Object.fromEntries(Object.entries(PRODUCTS).map(([k, p]) => [k, p.stock])),
    processedOps: [],
    imported: seedImported(),
    pushed: {},
    conflicts: [],
    syncLog: [
      { id: uid(), at: Date.now() - 38000, dir: 'pull', entity: 'orders', ok: true, text: 'Scheduled pull · 128 orders checked · 0 new · 2 duplicates skipped' },
    ],
    erp: {
      orders,
      customers: structuredClone(CUSTOMERS),
      stock: Object.fromEntries(Object.entries(PRODUCTS).map(([k, p]) => [k, p.stock])),
      resent: [],
      method: 'db',
      config: { host: 'erp-db.internal', database: 'ERP_LIVE', views: 'vw_pick_orders, vw_stock', user: 'pickflow_ro', schedule: '30', writeback: 'Staging table pf_pick_results' },
      autoSync: true,
      lastPull: Date.now() - 38000,
      lastPush: Date.now() - 38000,
    },
  };
};

const initialDevice = (): Device => ({
  session: null,
  deviceId: `iPad-${String(10 + Math.floor(Math.random() * 89))}`,
  offline: false,
  outbox: [],
  lastBatch: [],
  localTasks: {},
  user: null,
  recent: [],
  failed: 0,
  lockedUntil: 0,
  screen: 'login',
  tab: 'pick',
  taskId: null,
  sheetOpen: false,
  scanErr: false,
  badScan: '',
  period: 'today',
  filter: 'all',
});

/** A few earlier events from other staff so the audit trail isn't empty at the start of the demo. */
function seedEvents(): PickEvent[] {
  const now = Date.now();
  const rows: [string, PickEvent['type'], Record<string, unknown>, number][] = [
    ['Aaron K.', 'login', { device: 'iPad-02' }, 196],
    ['Aaron K.', 'task_start', { text: 'SO-48201 · Bluebird Bistro' }, 190],
    ['Aaron K.', 'pick', { code: 'DG2140', qty: 4, req: 4, manual: false }, 184],
    ['Tomás R.', 'flag', { code: 'FZ3307', reason: 'Out of stock' }, 96],
    ['Sam W.', 'flag', { code: 'DA0522', reason: 'Damaged stock' }, 61],
    ['Mei L.', 'task_finish', { text: 'SO-48205 · Harbourside Café' }, 42],
    ['Dana M.', 'reassign', { text: 'Run 4 – CBD (consolidated) assigned to Aaron K.' }, 27],
  ];
  return rows.map(([who, type, detail, min], i) => ({ id: `seed-${i}`, at: now - min * 60000, who, type, detail, synced: true }));
}

/* ================= Helpers ================= */

const toast = (msg: string) => ({ toast: { msg, id: Date.now() + Math.random() } });
const cap = <T,>(a: T[], n: number) => (a.length > n ? a.slice(a.length - n) : a);

/** Name of whoever is signed in on the dashboard (for audit entries). */
const actor = (s: Data) => s.session?.name ?? 'System';

const evStaff = (s: Data, type: PickEvent['type'], text: string) => ({
  events: [...s.events, { id: uid(), at: Date.now(), who: actor(s), type, detail: { text }, synced: true }],
});

const logSync = (s: Data, dir: SyncLogEntry['dir'], entity: string, ok: boolean, text: string) => ({
  syncLog: cap([...s.syncLog, { id: uid(), at: Date.now(), dir, entity, ok, text }], 200),
});

/** The task the picker has open: the device's offline copy wins over the server copy. */
const curTask = (s: Data) => (s.taskId ? s.localTasks[s.taskId] ?? s.tasks.find((t) => t.id === s.taskId) ?? null : null);

/* ================= Command reducer =================
 * Every picker action is a Cmd. The same pure reducer runs on the device (offline, optimistic)
 * and on the "server" (online, or when the outbox is replayed). Event IDs = command IDs, so a
 * replayed command can be recognised and ignored. */

interface Slice {
  tasks: PickTask[];
  stock: Record<string, number>;
  liveDiscrepancies: Discrepancy[];
  events: PickEvent[];
  customers: Record<string, Customer>;
}
interface Out {
  slice: Slice;
  toast?: string;
  ui?: Partial<Pick<Device, 'screen' | 'scanErr' | 'sheetOpen'>>;
}

const sliceOf = (s: Data): Slice => ({
  tasks: s.tasks,
  stock: s.stock,
  liveDiscrepancies: s.liveDiscrepancies,
  events: s.events,
  customers: s.customers,
});

export function reduceCmd(sl: Slice, c: Cmd, synced: boolean): Out {
  const ti = sl.tasks.findIndex((t) => t.id === c.taskId);
  if (ti < 0) return { slice: sl };
  const t = structuredClone(sl.tasks[ti]);
  const l = t.lines[t.idx];
  const p = PRODUCTS[l.code];
  let stock = sl.stock;
  let live = sl.liveDiscrepancies;
  let events = sl.events;
  let msg: string | undefined;
  const ui: Out['ui'] = {};
  const log = (type: PickEvent['type'], detail: Record<string, unknown> = {}) => {
    events = [...events, { id: c.opId, at: c.at, who: c.who, type, detail: { task: t.id, text: t.title, ...detail }, synced }];
  };
  const disc = (text: string, id: string) => {
    live = [...live.filter((d) => d.id !== id), { id, task: t.title, who: c.who, text, status: 'open' }];
  };
  t.lease = { device: c.device, picker: c.who, expiresAt: c.at + LEASE_MS };
  const a = c.args ?? {};

  switch (c.kind) {
    case 'start':
      if (t.status !== 'assigned') break;
      t.status = 'active';
      t.activeSince = c.at;
      t.startedAt = t.startedAt || c.at;
      log('task_start');
      break;
    case 'resume':
      if (t.status !== 'paused') break;
      t.status = 'active';
      t.activeSince = c.at;
      log('task_resume');
      break;
    case 'pause':
      if (t.status !== 'active') break;
      t.status = 'paused';
      t.elapsed += c.at - t.activeSince;
      log('task_pause');
      break;
    case 'scan':
      l.scan = 'ok';
      ui.scanErr = false;
      log('scan_ok', { code: l.code, barcode: p.barcode });
      break;
    case 'scanWrong':
      ui.scanErr = true;
      log('scan_mismatch', { expected: l.code, got: Object.keys(PRODUCTS).find((k) => PRODUCTS[k].barcode === a.v) ?? a.v ?? '' });
      break;
    case 'setQty':
      if (!l.done) l.qty = Math.max(0, l.qty + (a.d ?? 0));
      break;
    case 'confirm': {
      if (t.status !== 'active' || l.done || l.qty > l.req) return { slice: sl };
      const short = l.req - l.qty;
      l.done = true;
      l.picked = l.qty;
      l.manual = l.scan !== 'ok';
      l.flags = l.flags.filter((f) => !f.startsWith('Short'));
      const discId = `L-${t.id}-${l.code}-short`;
      if (short > 0) {
        l.flags.push(`Short ${short}`);
        disc(`${p.name}: picked ${l.qty} of ${l.req} CTN. Short ${short} at ${p.location}.`, discId);
      } else live = live.filter((d) => d.id !== discId);
      stock = { ...stock, [l.code]: (stock[l.code] ?? 0) - l.qty };
      const stay = needsUbd(l, sl.customers) && !ubdOk(l, sl.customers);
      if (!stay) {
        const n = nextOpenLine(t);
        if (n >= 0) t.idx = n;
      }
      ui.scanErr = false;
      log('pick', { code: l.code, qty: l.qty, req: l.req, manual: l.manual });
      msg = short > 0 ? `Short ${short} CTN flagged · supervisor notified` : stay ? 'Picked · now add the use-by dates for this line' : undefined;
      break;
    }
    case 'editLine':
      if (!l.done) break;
      stock = { ...stock, [l.code]: (stock[l.code] ?? 0) + (l.picked ?? 0) };
      l.done = false;
      l.qty = l.picked ?? l.qty;
      l.picked = null;
      break;
    case 'ubdAdd':
      l.ubd.push({ date: '', qty: Math.max(0, ubdTarget(l) - ubdSum(l)) });
      break;
    case 'ubdScan': {
      const rem = ubdTarget(l) - ubdSum(l);
      if (rem <= 0) {
        msg = 'Every carton on this line already has a use-by date';
        break;
      }
      l.ubd.push({ date: a.date ?? '', qty: rem });
      log('ubd_scan', { code: l.code, date: a.date, qty: rem });
      msg = `GS1-128 label read · use-by ${a.date} · ${rem} CTN`;
      break;
    }
    case 'ubdSetDate':
      if (l.ubd[a.i ?? -1]) {
        l.ubd[a.i!].date = a.v ?? '';
        log('ubd_entry', { code: l.code, date: a.v });
      }
      break;
    case 'ubdQty':
      if (l.ubd[a.i ?? -1]) l.ubd[a.i!].qty = Math.max(0, (Number(l.ubd[a.i!].qty) || 0) + (a.d ?? 0));
      break;
    case 'ubdRemove':
      if (l.ubd[a.i ?? -1]) l.ubd.splice(a.i!, 1);
      break;
    case 'flag': {
      const reason = (a.reason ?? 'sup') as FlagReason;
      const shortBy = l.req - l.qty;
      const label = reason === 'short' && shortBy > 0 ? `Short ${shortBy}` : FLAG_LABEL[reason];
      const text: Record<FlagReason, string> = {
        oos: `${p.name}: picked 0 of ${l.req} CTN. Out of stock at ${p.location}.`,
        dmg: `${p.name}: damaged stock at ${p.location}. Check before dispatch.`,
        short: shortBy > 0 ? `${p.name}: short ${shortBy} CTN at ${p.location}.` : `${p.name}: stock short at ${p.location}.`,
        sub: `${p.name}: substitution needed (${l.req} CTN required).`,
        sup: `${p.name}: picker asked for a supervisor at ${p.location}.`,
      };
      if (!l.flags.includes(label)) l.flags.push(label);
      if (reason === 'oos') {
        l.done = true;
        l.qty = 0;
        l.picked = 0;
        l.manual = l.scan !== 'ok';
        l.ubd = [];
        const n = nextOpenLine(t);
        if (n >= 0) t.idx = n;
      }
      disc(text[reason], `F-${c.opId}`);
      ui.sheetOpen = false;
      ui.scanErr = false;
      log('flag', { code: l.code, reason: label });
      msg = `Flagged: ${label} · supervisor notified`;
      break;
    }
    case 'finish':
      if (finishBlockers(t, sl.customers).length) return { slice: sl };
      if (t.status === 'active') t.elapsed += c.at - t.activeSince;
      t.status = 'done';
      t.finishedAt = c.at;
      t.lease = null;
      ui.screen = 'summary';
      ui.sheetOpen = false;
      log('task_finish');
      break;
  }

  const tasks = [...sl.tasks];
  tasks[ti] = t;
  return { slice: { ...sl, tasks, stock, liveDiscrepancies: live, events }, toast: msg, ui };
}

/** Replay a batch of commands on the server state with duplicate and lock checks. */
function replay(s: Data, batch: Cmd[]) {
  let sl = sliceOf(s);
  const processed = new Set(s.processedOps);
  let applied = 0;
  let dup = 0;
  const conflicts: Conflict[] = [];
  const now = Date.now();
  for (const c of batch) {
    if (processed.has(c.opId)) {
      dup++;
      continue;
    }
    const t = sl.tasks.find((x) => x.id === c.taskId);
    const block = t ? leaseBlock(t, c.device, c.who, now) : 'The task no longer exists.';
    if (block) {
      conflicts.push({ id: uid(), at: now, device: c.device, who: c.who, taskId: c.taskId, text: `${c.kind} rejected: ${block}` });
      continue;
    }
    sl = reduceCmd(sl, c, true).slice;
    processed.add(c.opId);
    applied++;
  }
  return { sl, processed: cap([...processed], 2000), applied, dup, conflicts };
}

/** Cartons picked in PickFlow but not yet pushed to the ERP, per product. */
const unpushed = (s: Data) => {
  const out: Record<string, number> = {};
  for (const t of s.tasks)
    for (const l of t.lines) {
      const cur = l.done ? l.picked ?? 0 : 0;
      const d = cur - (s.pushed[`${t.id}:${l.code}`] ?? 0);
      if (d) out[l.code] = (out[l.code] ?? 0) + d;
    }
  return out;
};

const orderNoOf = (b: BoardTask) => (b.label.startsWith('SO-') ? b.label.split(' · ')[0] : null);

/* ================= Split storage: shared → localStorage, device → sessionStorage ================= */

const STORE_KEY = 'pickflow';
const splitStorage: StateStorage = {
  getItem: (name) => {
    const shared = localStorage.getItem(name);
    const dev = sessionStorage.getItem(`${name}:device`);
    if (!shared && !dev) return null;
    const a = shared ? JSON.parse(shared) : { state: {} };
    const b = dev ? JSON.parse(dev) : { state: {} };
    return JSON.stringify({ state: { ...a.state, ...b.state }, version: a.version ?? b.version });
  },
  setItem: (name, value) => {
    const { state, version } = JSON.parse(value);
    const shared: Record<string, unknown> = {};
    const dev: Record<string, unknown> = {};
    for (const k of Object.keys(state)) ((DEVICE_KEYS as string[]).includes(k) ? dev : shared)[k] = state[k];
    localStorage.setItem(name, JSON.stringify({ state: shared, version }));
    sessionStorage.setItem(`${name}:device`, JSON.stringify({ state: dev, version }));
  },
  removeItem: (name) => {
    localStorage.removeItem(name);
    sessionStorage.removeItem(`${name}:device`);
  },
};

/* ================= Store ================= */

export const useStore = create<PickState>()(
  persist(
    (set, get) => {
      /** Navigation inside a task (no command, no sync needed). */
      const navTask = (fn: (t: PickTask) => void) =>
        set((s) => {
          const t = curTask(s);
          if (!t) return {};
          const c = structuredClone(t);
          fn(c);
          return s.localTasks[c.id]
            ? { localTasks: { ...s.localTasks, [c.id]: c }, scanErr: false, sheetOpen: false }
            : { tasks: s.tasks.map((x) => (x.id === c.id ? { ...x, idx: c.idx } : x)), scanErr: false, sheetOpen: false };
        });

      return {
        ...initialShared(),
        ...initialDevice(),
        toast: null,

        showToast: (msg) => set(toast(msg)),
        clearToast: (id) => set((s) => (s.toast?.id === id ? { toast: null } : {})),
        resetDemo: () =>
          set((s) => ({ ...initialShared(), ...initialDevice(), session: s.session, deviceId: s.deviceId, ...toast('Data reset') })),

        /* ----- auth ----- */
        login: (email, password) => {
          const s = get();
          const u = s.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
          if (!u || u.password !== password) return { ok: false, error: 'Email or password is incorrect.' };
          if (!u.active) return { ok: false, error: 'This account has been deactivated. Ask an admin.' };
          const perms = s.roles[u.role] ?? [];
          // The admin panel is for office staff; pickers sign in on the picker app with their PIN.
          if (!perms.some((p) => p !== 'tasks.pick' && p !== 'tasks.flag' && p !== 'ubd.enter'))
            return { ok: false, error: 'This account is for the picker app. Sign in there with your PIN.' };
          const session = { name: u.name, role: u.role };
          set({
            session,
            events: [...s.events, { id: uid(), at: Date.now(), who: u.name, type: 'login', detail: { device: 'Admin panel' }, synced: true }],
          });
          return { ok: true, session };
        },
        findPicker: (badge) => {
          const s = get();
          const id = badge.replace(/\D/g, '');
          const u = s.users.find((x) => x.badge === id);
          if (!id) return { ok: false, error: 'Enter your employee ID or scan your badge.' };
          if (!u) return { ok: false, error: `No employee with ID ${id}.` };
          if (!u.active) return { ok: false, error: 'This account is deactivated. See your supervisor.' };
          if (!(s.roles[u.role] ?? []).includes('tasks.pick')) return { ok: false, error: 'This ID can’t use the picker app. Use the admin panel.' };
          return { ok: true, name: u.name };
        },
        badgeLogin: (badge, pin) => {
          const s = get();
          const now = Date.now();
          if (s.lockedUntil > now) return { ok: false, error: `Too many attempts. Try again in ${Math.ceil((s.lockedUntil - now) / 1000)} s.` };
          const found = get().findPicker(badge);
          if (!found.ok) return found;
          const u = s.users.find((x) => x.name === found.name)!;
          if (u.pin !== pin) {
            const failed = s.failed + 1;
            if (failed >= 5) {
              set({ failed: 0, lockedUntil: now + 60_000 });
              return { ok: false, error: 'Too many wrong PINs. Sign-in is locked for 60 seconds.' };
            }
            set({ failed });
            return { ok: false, error: `Incorrect PIN · ${5 - failed} attempt${5 - failed === 1 ? '' : 's'} left` };
          }
          set({
            user: u.name,
            screen: 'tasks',
            failed: 0,
            lockedUntil: 0,
            recent: [u.badge, ...s.recent.filter((b) => b !== u.badge)].slice(0, 3),
            events: [...s.events, { id: uid(), at: now, who: u.name, type: 'login', detail: { device: s.deviceId }, synced: !s.offline }],
            ...toast(`Signed in · ${u.name}`),
          });
          return { ok: true };
        },
        logout: () => set({ session: null }),

        /* ----- picker device ----- */
        pickerLogout: () => {
          const s = get();
          const t = curTask(s);
          if (t?.status === 'active') get().dispatch('pause');
          set(() => ({
            user: null,
            screen: 'login',
            taskId: null,
            sheetOpen: false,
            scanErr: false,
          }));
        },
        setTab: (tab) => set({ tab }),
        goOffline: () => set({ offline: true, ...toast('Offline · picks are saved on this iPad and sync when Wi-Fi returns') }),
        goOnline: () => {
          const s = get();
          if (!s.offline) return;
          const { sl, processed, applied, dup, conflicts } = replay(s, s.outbox);
          set({
            ...sl,
            processedOps: processed,
            outbox: [],
            localTasks: {},
            lastBatch: s.outbox,
            offline: false,
            lastSync: Date.now(),
            conflicts: cap([...s.conflicts, ...conflicts], 100),
            liveDiscrepancies: [
              ...sl.liveDiscrepancies,
              ...conflicts.map((c) => ({ id: `C-${c.id}`, task: c.taskId, who: c.who, text: `Offline change from ${c.device} needs review: ${c.text}`, status: 'open' as const })),
            ],
            ...logSync(s, 'device', s.deviceId, conflicts.length === 0, `Reconnected · ${applied} change${applied === 1 ? '' : 's'} applied · ${dup} duplicate${dup === 1 ? '' : 's'} ignored · ${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'}`),
            ...toast(
              conflicts.length
                ? `Back online · ${applied} synced · ${conflicts.length} change(s) sent to the supervisor for review`
                : `Back online · ${applied} change${applied === 1 ? '' : 's'} synced · 0 duplicates`,
            ),
          });
        },
        toggleWifi: () => (get().offline ? get().goOnline() : get().goOffline()),
        replayLastBatch: () => {
          const s = get();
          if (!s.lastBatch.length) return set(toast('Nothing to re-send'));
          const { sl, processed, applied, dup } = replay(s, s.lastBatch);
          set({
            ...sl,
            processedOps: processed,
            ...logSync(s, 'device', s.deviceId, true, `Re-sent ${s.lastBatch.length} commands (lost acknowledgement) · ${dup} duplicates ignored · ${applied} applied`),
            ...toast(`Re-sent ${s.lastBatch.length} commands · ${dup} recognised as duplicates and ignored`),
          });
        },
        renewLease: () =>
          set((s) => {
            const t = s.tasks.find((x) => x.id === s.taskId);
            if (s.offline || !t || t.status !== 'active' || t.lease?.device !== s.deviceId) return {};
            return { tasks: s.tasks.map((x) => (x.id === t.id ? { ...x, lease: { ...x.lease!, expiresAt: Date.now() + LEASE_MS } } : x)) };
          }),

        /* ----- commands ----- */
        dispatch: (kind, args) => {
          const s = get();
          const t = curTask(s);
          if (!t || !s.user) return false;
          const c: Cmd = { opId: uid(), at: Date.now(), device: s.deviceId, who: s.user, taskId: t.id, kind, args };
          if (s.offline) {
            if (kind === 'start') {
              set(toast('No Wi-Fi: new tasks need a connection so two pickers can’t take the same task. Continue a task already on this iPad.'));
              return false;
            }
            const server = s.tasks.find((x) => x.id === t.id)!;
            const block = s.localTasks[t.id] ? null : leaseBlock(server, s.deviceId, s.user, c.at);
            if (block) {
              set(toast(block));
              return false;
            }
            const r = reduceCmd({ tasks: [t], stock: s.stock, liveDiscrepancies: [], events: [], customers: s.customers }, c, false);
            set({ localTasks: { ...s.localTasks, [t.id]: r.slice.tasks[0] }, outbox: [...s.outbox, c], ...r.ui, ...(r.toast ? toast(r.toast) : {}) });
            return true;
          }
          const server = s.tasks.find((x) => x.id === t.id)!;
          const block = leaseBlock(server, s.deviceId, s.user, c.at);
          if (block) {
            set({
              conflicts: cap([...s.conflicts, { id: uid(), at: c.at, device: s.deviceId, who: s.user, taskId: t.id, text: `${kind} blocked: ${block}` }], 100),
              ...toast(block),
            });
            return false;
          }
          const r = reduceCmd(sliceOf(s), c, true);
          set({ ...r.slice, processedOps: cap([...s.processedOps, c.opId], 2000), lastSync: c.at, ...r.ui, ...(r.toast ? toast(r.toast) : {}) });
          return true;
        },
        openTask: (id) => {
          const s = get();
          const t = s.localTasks[id] ?? s.tasks.find((x) => x.id === id);
          if (!t) return;
          if (t.status === 'done') return set({ taskId: id, screen: 'summary' });
          // One task, one iPad: don't even open a task another device is holding.
          const server = s.tasks.find((x) => x.id === id);
          const block = server && s.user && !s.localTasks[id] ? leaseBlock(server, s.deviceId, s.user, Date.now()) : null;
          if (block) {
            set({
              conflicts: cap([...s.conflicts, { id: uid(), at: Date.now(), device: s.deviceId, who: s.user ?? '', taskId: id, text: `open blocked: ${block}` }], 100),
              ...toast(block),
            });
            return;
          }
          set({ taskId: id, scanErr: false, sheetOpen: false, tab: 'pick' });
          const ok = t.status === 'assigned' ? get().dispatch('start') : t.status === 'paused' ? get().dispatch('resume') : true;
          set(ok ? { screen: 'task' } : { screen: 'tasks', taskId: null });
        },
        backToTasks: () => {
          const t = curTask(get());
          if (t?.status === 'active' && get().dispatch('pause')) set(toast('Task paused · the timer stops until you resume'));
          set({ screen: 'tasks', sheetOpen: false, scanErr: false });
        },
        pause: () => void get().dispatch('pause'),
        resume: () => void get().dispatch('resume'),
        goto: (i) => navTask((t) => void (t.idx = i)),
        next: () =>
          navTask((t) => {
            const n = nextOpenLine(t);
            t.idx = n >= 0 ? n : (t.idx + 1) % t.lines.length;
          }),
        scan: () => void get().dispatch('scan'),
        scanWrong: () => void get().dispatch('scanWrong'),
        scanBarcode: (code) => {
          const t = curTask(get());
          if (!t) return;
          const v = code.replace(/\s/g, '');
          // An empty submit is the scanner trigger reading the carton in front of the picker.
          if (!v || v === PRODUCTS[t.lines[t.idx].code].barcode) {
            set({ badScan: '' });
            get().dispatch('scan');
          } else {
            set({ badScan: v });
            get().dispatch('scanWrong', { v });
          }
        },
        setQty: (d) => void get().dispatch('setQty', { d }),
        confirm: () => void get().dispatch('confirm'),
        editLine: () => void get().dispatch('editLine'),
        ubdAdd: () => void get().dispatch('ubdAdd'),
        ubdScan: () => void get().dispatch('ubdScan', { date: isoDatePlus(6 + Math.floor(Math.random() * 20)) }),
        ubdSetDate: (i, v) => void get().dispatch('ubdSetDate', { i, v }),
        ubdQty: (i, d) => void get().dispatch('ubdQty', { i, d }),
        ubdRemove: (i) => void get().dispatch('ubdRemove', { i }),
        openSheet: () => set({ sheetOpen: true }),
        closeSheet: () => set({ sheetOpen: false }),
        flag: (reason) => void get().dispatch('flag', { reason }),
        finish: () => void get().dispatch('finish'),

        /* ----- supervisor ----- */
        setFilter: (f) => set((s) => ({ filter: s.filter === f ? 'all' : f })),
        moveUp: (id) =>
          set((s) => {
            const i = s.boardOrder.indexOf(id);
            if (i <= 0) return {};
            const o = [...s.boardOrder];
            [o[i - 1], o[i]] = [o[i], o[i - 1]];
            return { boardOrder: o, ...evStaff(s, 'priority', `${s.board[id].label} moved up the queue`), ...toast(`${s.board[id].label} moved up`) };
          }),
        toggleUrgent: (id) =>
          set((s) => ({
            urgent: { ...s.urgent, [id]: !s.urgent[id] },
            ...evStaff(s, 'priority', `${s.board[id]?.label ?? s.tasks.find((t) => t.id === id)?.title} ${s.urgent[id] ? 'no longer urgent' : 'marked urgent'}`),
            ...toast(s.urgent[id] ? 'Urgent flag removed' : 'Marked urgent · moved to the top of the queue'),
          })),
        reassign: (id, picker) =>
          set((s) => {
            const live = s.tasks.find((t) => t.id === id);
            if (live) {
              const held = live.lease && live.lease.expiresAt > Date.now();
              if (live.status === 'active' || held)
                return toast(`${live.assignee} has this task open on ${live.lease?.device ?? 'an iPad'}. Release the lock first (Sync & offline).`);
              if (live.status === 'done') return toast('This task is already finished.');
              const text = `${live.title} allocated to ${picker || 'nobody'}`;
              return { tasks: s.tasks.map((t) => (t.id === id ? { ...t, assignee: picker } : t)), ...evStaff(s, 'reassign', text), ...toast(text) };
            }
            const row = s.board[id];
            if (row.status === 'in_progress' && row.picker && picker !== row.picker)
              return toast(`${row.picker} is picking this task right now. Ask them to pause it before reassigning.`);
            const text = picker ? `${row.label} assigned to ${picker}` : `${row.label} unassigned`;
            return { board: { ...s.board, [id]: { ...row, picker } }, ...evStaff(s, 'reassign', text), ...toast(text) };
          }),
        checkTask: (id) =>
          set((s) => {
            const live = s.tasks.find((t) => t.id === id);
            const label = live?.title ?? s.board[id]?.label;
            if (!label) return {};
            return {
              ...(live
                ? { tasks: s.tasks.map((t) => (t.id === id ? { ...t, checked: true, lease: null } : t)) }
                : { board: { ...s.board, [id]: { ...s.board[id], status: 'completed' as const } } }),
              ...evStaff(s, 'task_checked', `${label} checked and completed`),
              ...toast(`${label} checked · the ERP order is updated on the next push`),
            };
          }),
        resolveDiscrepancy: (id, mode) =>
          set((s) => {
            const close = (d: Discrepancy) => (d.id === id ? { ...d, status: 'closed' as const } : d);
            const d = [...s.discrepancies, ...s.liveDiscrepancies].find((x) => x.id === id);
            return {
              ...evStaff(s, 'discrepancy_resolved', `${mode === 'ok' ? 'Accepted' : 'Sent back'}: ${d?.text ?? id}`),
              discrepancies: s.discrepancies.map(close),
              liveDiscrepancies: s.liveDiscrepancies.map(close),
              ...toast(mode === 'ok' ? 'Accepted · the ERP order will be adjusted' : 'Sent back to the picker for a recount'),
            };
          }),
        releaseLease: (taskId) =>
          set((s) => {
            const t = s.tasks.find((x) => x.id === taskId);
            if (!t?.lease) return toast('This task isn’t locked.');
            const now = Date.now();
            return {
              tasks: s.tasks.map((x) =>
                x.id === taskId
                  ? { ...x, lease: null, ...(x.status === 'active' ? { status: 'paused' as const, elapsed: x.elapsed + (now - x.activeSince) } : {}) }
                  : x,
              ),
              ...evStaff(s, 'reassign', `Lock on ${t.title} released from ${t.lease.device}`),
              ...toast(`Lock released · ${t.title} can be reopened or reallocated`),
            };
          }),
        simulateSecondDevice: (taskId) =>
          set((s) => {
            const t = s.tasks.find((x) => x.id === taskId);
            if (!t) return {};
            const block = leaseBlock(t, 'iPad-99', t.assignee, Date.now());
            const text = block ? `iPad-99 tried to open ${t.title}: blocked. ${block}` : `iPad-99 could open ${t.title}: it wasn’t locked. Once it starts, every other iPad is blocked.`;
            return {
              ...(block ? { conflicts: cap([...s.conflicts, { id: uid(), at: Date.now(), device: 'iPad-99', who: t.assignee, taskId, text: `open blocked: ${block}` }], 100) } : {}),
              ...logSync(s, 'device', 'iPad-99', !block, text),
              ...toast(text),
            };
          }),

        /* ----- admin ----- */
        setMethod: (m) =>
          set((s) => {
            if (s.method === m) return {};
            const t = curTask(s);
            const leaving = t && t.method !== m && (s.screen === 'task' || s.screen === 'summary');
            return {
              method: m,
              ...(leaving ? { screen: 'tasks' as const, sheetOpen: false } : {}),
              ...evStaff(s, 'setting', `Picking method set to ${METHOD_LABEL[m]}`),
              ...toast(`Picking method set to “${METHOD_LABEL[m]}”`),
            };
          }),
        setBenchmark: (zone, n) => set((s) => ({ benchmarks: { ...s.benchmarks, [zone]: Math.max(0, Math.round(n || 0)) } })),
        addUser: (u) => {
          const s = get();
          const name = u.name.trim();
          const email = u.email.trim().toLowerCase();
          if (!name || !email) return 'Name and email are required.';
          if (!/^\S+@\S+\.\S+$/.test(email)) return 'Enter a valid email address.';
          if (s.users.some((x) => x.email === email)) return 'A user with this email already exists.';
          if (s.users.some((x) => x.name.toLowerCase() === name.toLowerCase())) return 'A user with this name already exists.';
          if (!/^\d{4}$/.test(u.pin)) return 'PIN must be 4 digits.';
          if (u.password.length < 6) return 'Password must be at least 6 characters.';
          if (!s.roles[u.role]) return 'Choose a role.';
          const badge = String(Math.max(1000, ...s.users.map((x) => Number(x.badge) || 0)) + 1);
          set({
            users: [...s.users, { ...u, name, email, badge, id: email.split('@')[0] + '-' + uid().slice(0, 4), active: true }],
            ...evStaff(s, 'setting', `User ${name} created as ${u.role}`),
            ...toast(`${name} created as ${u.role}`),
          });
          return null;
        },
        updateUser: (id, patch) =>
          set((s) => {
            const u = s.users.find((x) => x.id === id);
            if (!u) return {};
            if (u.id === s.users.find((x) => x.name === s.session?.name)?.id && patch.role && patch.role !== u.role && !(s.roles[patch.role] ?? []).includes('users.manage'))
              return toast('You can’t remove your own user-management access.');
            return {
              users: s.users.map((x) => (x.id === id ? { ...x, ...patch } : x)),
              ...evStaff(s, 'setting', `${u.name} updated${patch.role ? ` · role ${patch.role}` : ''}`),
            };
          }),
        toggleUserActive: (id) =>
          set((s) => {
            const u = s.users.find((x) => x.id === id);
            if (!u) return {};
            if (u.name === s.session?.name) return toast('You can’t deactivate your own account.');
            return {
              users: s.users.map((x) => (x.id === id ? { ...x, active: !x.active } : x)),
              ...evStaff(s, 'setting', `${u.name} ${u.active ? 'deactivated' : 'reactivated'}`),
              ...toast(`${u.name} ${u.active ? 'deactivated · can no longer sign in' : 'reactivated'}`),
            };
          }),
        togglePermission: (role, perm) =>
          set((s) => {
            if (role === 'Admin' && ADMIN_LOCKED.includes(perm)) return toast('Admin always keeps user and role management.');
            const has = (s.roles[role] ?? []).includes(perm);
            return {
              roles: { ...s.roles, [role]: has ? s.roles[role].filter((p) => p !== perm) : [...s.roles[role], perm] },
              ...evStaff(s, 'setting', `${role}: ${has ? 'removed' : 'granted'} ${perm}`),
            };
          }),
        addRole: (name, copyFrom) => {
          const n = name.trim();
          const s = get();
          if (!n || s.roles[n]) {
            set(toast(n ? `Role ${n} already exists` : 'Enter a role name'));
            return false;
          }
          set({ roles: { ...s.roles, [n]: [...(s.roles[copyFrom] ?? [])] }, ...evStaff(s, 'setting', `Role ${n} created from ${copyFrom}`), ...toast(`Role “${n}” created`) });
          return true;
        },
        deleteRole: (name) =>
          set((s) => {
            if (BUILT_IN_ROLES.includes(name)) return toast('Built-in roles can’t be deleted.');
            if (s.users.some((u) => u.role === name)) return toast('Move users off this role first.');
            const roles = { ...s.roles };
            delete roles[name];
            return { roles, ...evStaff(s, 'setting', `Role ${name} deleted`), ...toast(`Role “${name}” deleted`) };
          }),
        addLocation: (code, zone) => {
          const c = code.trim().toUpperCase();
          if (!/^[A-Z]{2}-\d{2}-[A-Z]\d$/.test(c)) {
            set(toast('Use the format ZZ-00-A0, e.g. FZ-04-A1'));
            return false;
          }
          if (get().locations.some((l) => l.code === c)) {
            set(toast(`${c} already exists`));
            return false;
          }
          set((s) => ({ locations: [...s.locations, { code: c, zone, active: true }], ...evStaff(s, 'setting', `Location ${c} added`), ...toast(`Location ${c} added`) }));
          return true;
        },
        toggleLocation: (code) =>
          set((s) => {
            const l = s.locations.find((x) => x.code === code);
            if (!l) return {};
            const inUse = Object.values(PRODUCTS).some((p) => p.location === code);
            if (l.active && inUse) return toast(`${code} still holds stock. Re-slot the product before deactivating.`);
            return {
              locations: s.locations.map((x) => (x.code === code ? { ...x, active: !x.active } : x)),
              ...evStaff(s, 'setting', `Location ${code} ${l.active ? 'deactivated' : 'reactivated'}`),
            };
          }),

        /* ----- ERP integration ----- */
        erpPull: (quiet = false) =>
          set((s) => {
            if (s.offline) return quiet ? {} : toast('This device is offline. ERP sync runs from the server.');
            const board = { ...s.board };
            const boardOrder = [...s.boardOrder];
            const imported = { ...s.imported };
            let nw = 0;
            let upd = 0;
            for (const o of s.erp.orders) {
              const v = imported[o.orderNo];
              const cartons = o.lines.reduce((a, l) => a + l.qty, 0);
              if (v === undefined) {
                if (o.status === 'dispatched') continue;
                const id = `E-${o.orderNo}`;
                board[id] = {
                  id, label: `${o.orderNo} · ${s.erp.customers[o.customer]?.name ?? o.customer}`, method: 'order', run: o.run, picker: '',
                  cartons, orders: 1, picked: 0, status: 'waiting', ubd: o.lines.some((l) => PRODUCTS[l.code]?.ubd) && !!s.erp.customers[o.customer]?.ubdRequired,
                };
                boardOrder.push(id);
                imported[o.orderNo] = o.version;
                nw++;
              } else if (o.version > v) {
                const id = `E-${o.orderNo}`;
                if (board[id]) board[id] = { ...board[id], cartons };
                imported[o.orderNo] = o.version;
                upd++;
              }
            }
            const dup = s.erp.resent.length;
            const ubdChanges = Object.keys(s.erp.customers).filter((k) => s.erp.customers[k].ubdRequired !== s.customers[k]?.ubdRequired).length;
            const pending = unpushed(s);
            const stock = Object.fromEntries(Object.keys(s.erp.stock).map((k) => [k, s.erp.stock[k] - (pending[k] ?? 0)]));
            const changed = nw + upd + dup + ubdChanges > 0 || JSON.stringify(stock) !== JSON.stringify(s.stock);
            if (quiet && !changed) return { erp: { ...s.erp, lastPull: Date.now() }, lastSync: Date.now() };
            const text = `Orders: ${nw} new, ${upd} updated, ${dup} duplicate${dup === 1 ? '' : 's'} skipped · customers: ${ubdChanges} UBD change${ubdChanges === 1 ? '' : 's'} · stock: ${Object.keys(stock).length} products · ${s.locations.length} locations · 4 runs`;
            return {
              board,
              boardOrder,
              imported,
              customers: structuredClone(s.erp.customers),
              stock,
              erp: { ...s.erp, resent: [], lastPull: Date.now() },
              lastSync: Date.now(),
              ...logSync(s, 'pull', 'orders, products, customers, locations, runs', true, text),
              ...(nw ? evStaff(s, 'erp_sync', `Pulled ${nw} new order${nw === 1 ? '' : 's'} from the ERP`) : {}),
              ...(quiet && !nw && !dup ? {} : toast(`ERP pull · ${nw} new order${nw === 1 ? '' : 's'} · ${dup} duplicate${dup === 1 ? '' : 's'} skipped`)),
            };
          }),
        erpPush: (quiet = false) =>
          set((s) => {
            if (s.offline) return quiet ? {} : toast('This device is offline. Picks are queued and pushed after reconnecting.');
            const orders = structuredClone(s.erp.orders);
            const byNo = new Map(orders.map((o) => [o.orderNo, o]));
            const erpStock = { ...s.erp.stock };
            const pushed = { ...s.pushed };
            let picks = 0;
            let statuses = 0;
            let notes = 0;
            const bump = (no: string, target: ErpOrder['status']) => {
              const o = byNo.get(no);
              if (o && erpRank(target) > erpRank(o.status)) {
                o.status = target;
                statuses++;
              }
            };
            for (const t of s.tasks.filter((x) => x.method === s.method)) {
              for (const l of t.lines) {
                const cur = l.done ? l.picked ?? 0 : 0;
                const key = `${t.id}:${l.code}`;
                const delta = cur - (pushed[key] ?? 0);
                if (delta !== 0) {
                  erpStock[l.code] = (erpStock[l.code] ?? 0) - delta;
                  pushed[key] = cur;
                  picks++;
                }
                const shares = splitPicked({ ...l, picked: cur });
                const ubdShares = splitUbd(l.ubd, shares);
                l.split.forEach((sp, j) => {
                  const o = byNo.get(sp.orderNo);
                  const ol = o?.lines.find((x) => x.code === l.code);
                  if (!o || !ol) return;
                  ol.picked = l.done ? shares[j] : null;
                  ol.ubd = l.done ? ubdShares[j] : [];
                  for (const f of l.flags) {
                    const note = `${PRODUCTS[l.code].name}: ${f}`;
                    if (!o.notes.includes(note)) {
                      o.notes.push(note);
                      notes++;
                    }
                  }
                });
              }
              for (const no of new Set(t.lines.flatMap((l) => l.split.map((x) => x.orderNo)))) bump(no, taskToErp(t));
            }
            for (const id of s.boardOrder) {
              const b = s.board[id];
              const no = orderNoOf(b);
              if (no) bump(no, boardToErp(b));
            }
            const changed = picks + statuses + notes > 0;
            if (quiet && !changed) return { erp: { ...s.erp, lastPush: Date.now() } };
            const text = `${picks} pick quantit${picks === 1 ? 'y' : 'ies'} · ${statuses} order status update${statuses === 1 ? '' : 's'} · ${notes} shortage/discrepancy note${notes === 1 ? '' : 's'} · idempotent (keyed by task + product)`;
            return {
              erp: { ...s.erp, orders, stock: erpStock, lastPush: Date.now() },
              pushed,
              lastSync: Date.now(),
              ...logSync(s, 'push', 'picks, statuses, flags', true, text),
              ...(quiet ? {} : toast(changed ? `Pushed to ERP · ${picks} picks · ${statuses} status updates · ${notes} notes` : 'ERP is up to date · nothing to push')),
            };
          }),
        setAutoSync: (on) => set((s) => ({ erp: { ...s.erp, autoSync: on }, ...evStaff(s, 'setting', `Automatic ERP sync ${on ? 'on' : 'off'}`), ...toast(`Automatic sync ${on ? 'on · every 10 seconds' : 'off · use Pull / Push'}`) })),
        setIntegrationMethod: (m) => set((s) => ({ erp: { ...s.erp, method: m }, ...evStaff(s, 'setting', `ERP integration method set to ${m}`) })),
        setIntegrationConfig: (key, v) => set((s) => ({ erp: { ...s.erp, config: { ...s.erp.config, [key]: v } } })),
        testConnection: () =>
          set((s) => {
            const ms = 90 + Math.floor(Math.random() * 120);
            const text = { api: 'REST API reachable · OAuth token OK', db: 'Read-only views reachable · write-back staging table OK', file: 'SFTP folder reachable · last file 2 min ago', ipaas: 'Middleware flow healthy · 0 failed messages' }[s.erp.method];
            return { ...logSync(s, 'pull', 'connection test', true, `${text} · ${ms} ms`), ...toast(`Connection OK · ${ms} ms · ${text}`) };
          }),
        erpCreateOrder: (customer, run, lines) => {
          const s = get();
          const max = Math.max(...s.erp.orders.map((o) => Number(o.orderNo.slice(3)) || 0));
          const orderNo = `SO-${max + 1}`;
          const order: ErpOrder = {
            orderNo, customer, run, status: 'new', createdAt: Date.now(), version: 1, notes: [],
            lines: lines.filter(([, q]) => q > 0).map(([code, qty]) => ({ code, qty, picked: null, ubd: [] })),
          };
          set({ erp: { ...s.erp, orders: [...s.erp.orders, order] }, ...toast(`${orderNo} created in the ERP · it reaches PickFlow on the next pull`) });
          return orderNo;
        },
        erpToggleCustomerUbd: (code) =>
          set((s) => {
            const c = s.erp.customers[code];
            return {
              erp: { ...s.erp, customers: { ...s.erp.customers, [code]: { ...c, ubdRequired: !c.ubdRequired } } },
              ...toast(`ERP: ${c.name} ${c.ubdRequired ? 'no longer requires' : 'now requires'} use-by dates · applied on the next pull`),
            };
          }),
        erpResend: (orderNo) =>
          set((s) => ({ erp: { ...s.erp, resent: [...s.erp.resent, orderNo] }, ...toast(`ERP re-sent ${orderNo} · PickFlow will recognise it as a duplicate`) })),
        erpSetStock: (code, n) => set((s) => ({ erp: { ...s.erp, stock: { ...s.erp.stock, [code]: Math.max(0, Math.round(n || 0)) } } })),
        erpDispatch: (orderNo) =>
          set((s) => {
            const o = s.erp.orders.find((x) => x.orderNo === orderNo);
            if (!o || o.status !== 'checked') return toast('Only checked orders can be dispatched.');
            return { erp: { ...s.erp, orders: s.erp.orders.map((x) => (x.orderNo === orderNo ? { ...x, status: 'dispatched' as const } : x)) }, ...toast(`${orderNo} dispatched on ${o.run}`) };
          }),

        setPeriod: (p) => set({ period: p }),
      };
    },
    {
      name: STORE_KEY,
      version: 5, // bump when the saved shape changes; older saved data is discarded
      migrate: () => ({ ...initialShared(), ...initialDevice() }) as unknown as PickState,
      storage: createJSONStorage(() => splitStorage),
      skipHydration: true,
      partialize: (s) =>
        Object.fromEntries(Object.entries(s).filter(([k, v]) => typeof v !== 'function' && k !== 'toast')) as Partial<PickState>,
    },
  ),
);

export const STORE_STORAGE_KEY = STORE_KEY;

/* ================= Hooks ================= */

/** The task the picker currently has open (device copy while offline). */
export const useCurrentTask = () => useStore((s) => (s.taskId ? s.localTasks[s.taskId] ?? s.tasks.find((t) => t.id === s.taskId) ?? null : null));

/** Role of the signed-in user (live, so role changes apply straight away). */
export const useRole = () =>
  useStore((s) => (s.session ? s.users.find((u) => u.name === s.session!.name)?.role ?? s.session.role : undefined));

export const useCan = (perm: Permission) => {
  const role = useRole();
  return useStore((s) => !!role && (s.roles[role] ?? []).includes(perm));
};
