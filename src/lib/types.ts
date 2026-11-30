export type ZoneCode = 'FZ' | 'CH' | 'DA' | 'DG' | 'BK' | 'GN';
export type RunCode = 'R1' | 'R2' | 'R3' | 'R4';
export type PickMethod = 'order' | 'run' | 'zone';

export interface Product {
  name: string;
  zone: ZoneCode;
  location: string; // e.g. "FZ-02-B1"
  unitsPerCarton: number;
  barcode: string;
  ubd: boolean; // perishable, may need a use-by date
  stock: number; // cartons on hand, from the ERP
}

export interface Customer {
  name: string;
  ubdRequired: boolean;
}

/** One customer's share of a pick line (several entries for run/zone picking). */
export interface Split {
  customer: string;
  orderNo: string;
  qty: number;
}

export interface UbdBatch {
  date: string; // yyyy-mm-dd
  qty: number;
}

export interface PickLine {
  code: string; // product code
  split: Split[];
  req: number; // required cartons = sum(split.qty)
  qty: number; // current stepper value
  done: boolean;
  picked: number | null; // set on confirm
  scan: 'ok' | null;
  manual: boolean; // confirmed without a scan
  ubd: UbdBatch[];
  flags: string[]; // 'Out of stock', 'Damaged stock', 'Short 2', …
}

export type TaskStatus = 'assigned' | 'active' | 'paused' | 'done';

export interface PickTask {
  id: string;
  method: PickMethod;
  title: string;
  sub: string;
  run: RunCode;
  lines: PickLine[];
  status: TaskStatus;
  elapsed: number; // ms accumulated before the current active stretch
  activeSince: number; // epoch ms when last started/resumed
  idx: number; // current line index
  startedAt: number; // epoch ms of the first start (0 = not started)
  finishedAt: number;
  checked: boolean; // supervisor has checked the finished task
  assignee: string; // picker the task is allocated to
  lease: Lease | null; // which iPad currently holds the task (prevents double picking)
}

/** A task is held by exactly one device at a time. */
export interface Lease {
  device: string;
  picker: string;
  expiresAt: number;
}

export type BoardStatus =
  | 'waiting'
  | 'in_progress'
  | 'paused'
  | 'awaiting_check'
  | 'completed'
  | 'discrepancy';

export interface BoardTask {
  id: string;
  label: string;
  method: PickMethod;
  run: RunCode | null;
  picker: string;
  cartons: number;
  orders: number;
  picked: number;
  status: BoardStatus;
  live?: boolean;
  ubd?: boolean; // a customer on this task needs use-by dates
}

export interface Discrepancy {
  id: string;
  task: string;
  who: string;
  text: string;
  status: 'open' | 'closed';
}

export interface PickEvent {
  id: string;
  at: number;
  who: string | null;
  type:
    | 'login'
    | 'task_start'
    | 'task_pause'
    | 'task_resume'
    | 'task_finish'
    | 'scan_ok'
    | 'scan_mismatch'
    | 'pick'
    | 'flag'
    | 'ubd_entry'
    | 'ubd_scan'
    | 'task_checked'
    | 'reassign'
    | 'priority'
    | 'discrepancy_resolved'
    | 'setting'
    | 'erp_sync';
  detail: unknown;
  synced: boolean;
}

/** Built-in roles are Picker, Supervisor and Admin; admins can add their own. */
export type Role = string;

export type Permission =
  | 'dashboard.view'
  | 'tasks.pick'
  | 'tasks.flag'
  | 'ubd.enter'
  | 'tasks.assign'
  | 'tasks.check'
  | 'discrepancies.review'
  | 'reports.view'
  | 'reports.export'
  | 'erp.view'
  | 'erp.manage'
  | 'integration.manage'
  | 'picking.configure'
  | 'settings.manage'
  | 'users.manage'
  | 'roles.manage'
  | 'audit.view'
  | 'sync.manage';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  badge: string; // employee ID, printed as a barcode on the staff badge
  pin: string; // 4-digit PIN for the picker iPad
  password: string; // demo only; hashed server-side in production
  active: boolean;
}

export interface Session {
  name: string;
  role: Role;
}

export interface WarehouseLocation {
  code: string; // e.g. "FZ-01-A2"
  zone: ZoneCode;
  active: boolean;
}

/* ---------- offline commands ---------- */

export type CmdKind =
  | 'start' | 'pause' | 'resume' | 'scan' | 'scanWrong' | 'setQty' | 'confirm' | 'editLine'
  | 'ubdAdd' | 'ubdScan' | 'ubdSetDate' | 'ubdQty' | 'ubdRemove' | 'flag' | 'finish';

/** Every picker action is a command with a unique ID, so it can be queued offline and replayed safely. */
export interface Cmd {
  opId: string;
  at: number;
  device: string;
  who: string;
  taskId: string;
  kind: CmdKind;
  args?: { i?: number; d?: number; v?: string; reason?: string; date?: string };
}

export interface Conflict {
  id: string;
  at: number;
  device: string;
  who: string;
  taskId: string;
  text: string;
}

/* ---------- mini ERP ---------- */

export type ErpStatus = 'new' | 'allocated' | 'picking' | 'picked' | 'checked' | 'dispatched';

export interface ErpLine {
  code: string;
  qty: number; // ordered cartons
  picked: number | null; // pushed back from PickFlow
  ubd: UbdBatch[];
}

export interface ErpOrder {
  orderNo: string;
  customer: string;
  run: RunCode;
  lines: ErpLine[];
  status: ErpStatus;
  createdAt: number;
  version: number;
  notes: string[]; // shortages, substitutions, discrepancies pushed from PickFlow
}

export type IntegrationMethod = 'api' | 'db' | 'file' | 'ipaas';
export type ErpEntity = 'orders' | 'products' | 'customers' | 'locations' | 'runs';

export interface SyncLogEntry {
  id: string;
  at: number;
  dir: 'pull' | 'push' | 'device';
  entity: string;
  ok: boolean;
  text: string;
}
