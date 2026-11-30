import { beforeEach, describe, expect, it } from 'vitest';

// Minimal Web Storage stand-in so the persisted store can run under Node.
class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
}
Object.assign(globalThis, { localStorage: new MemStorage(), sessionStorage: new MemStorage() });

const { useStore } = await import('./store');
const S = () => useStore.getState();

beforeEach(() => {
  S().resetDemo();
  useStore.setState({ user: 'Priya S.', session: { name: 'Chris V.', role: 'Admin' }, deviceId: 'iPad-07' });
});

describe('offline outbox and duplicate guard', () => {
  it('queues commands offline and applies each exactly once', () => {
    S().openTask('T1');
    S().goOffline();
    S().scan();
    S().confirm();
    expect(S().outbox).toHaveLength(2);
    expect(S().tasks.find((t) => t.id === 'T1')!.lines[0].done).toBe(false); // server hasn't seen it
    expect(S().localTasks.T1.lines[0].done).toBe(true); // the iPad has

    S().goOnline();
    const t = S().tasks.find((x) => x.id === 'T1')!;
    expect(t.lines[0].done).toBe(true);
    expect(S().outbox).toHaveLength(0);
    const picks = S().events.filter((e) => e.type === 'pick').length;

    S().replayLastBatch(); // lost acknowledgement: the same commands arrive again
    expect(S().events.filter((e) => e.type === 'pick').length).toBe(picks);
    expect(S().syncLog.at(-1)!.text).toMatch(/2 duplicates ignored/);
  });

  it('blocks a second iPad from a task that is locked', () => {
    S().openTask('T1');
    useStore.setState({ deviceId: 'iPad-99' });
    expect(S().dispatch('pause')).toBe(false);
    expect(S().conflicts.at(-1)!.text).toMatch(/Already open on iPad-07/);
  });

  it('refuses to start a new task offline', () => {
    S().goOffline();
    S().openTask('T1');
    expect(S().screen).toBe('tasks');
    expect(S().outbox).toHaveLength(0);
  });
});

describe('ERP pull and push', () => {
  it('imports new orders once and skips re-sent duplicates', () => {
    const before = Object.keys(S().board).length;
    S().erpPull();
    expect(Object.keys(S().board).length).toBe(before + 2); // SO-48240, SO-48241
    S().erpResend('SO-48240');
    S().erpPull();
    expect(Object.keys(S().board).length).toBe(before + 2);
    expect(S().syncLog.at(-1)!.text).toMatch(/1 duplicate skipped/);
  });

  it('pushes picks idempotently and moves the ERP order status forward', () => {
    S().openTask('T1');
    S().confirm(); // 2 CTN rice
    const erpBefore = S().erp.stock.DG2001;
    S().erpPush();
    expect(S().erp.stock.DG2001).toBe(erpBefore - 2);
    expect(S().erp.orders.find((o) => o.orderNo === 'SO-48213')!.status).toBe('picking');
    S().erpPush();
    expect(S().erp.stock.DG2001).toBe(erpBefore - 2); // pushing again changes nothing
  });
});

describe('roles and users', () => {
  it('validates and creates users', () => {
    expect(S().addUser({ name: 'Alex P.', email: 'bad', role: 'Picker', pin: '1234', password: 'secret1' })).toMatch(/valid email/);
    expect(S().addUser({ name: 'Alex P.', email: 'alex@x.demo', role: 'Picker', pin: '12', password: 'secret1' })).toMatch(/PIN/);
    expect(S().addUser({ name: 'Alex P.', email: 'alex@x.demo', role: 'Picker', pin: '1234', password: 'secret1' })).toBeNull();
    // Pickers use the picker app (PIN); the admin panel turns them away.
    expect(S().login('alex@x.demo', 'secret1').ok).toBe(false);
    const alex = S().users.find((u) => u.name === 'Alex P.')!;
    expect(alex.badge).toBe('3002');
    expect(S().badgeLogin(alex.badge, '1234').ok).toBe(true);
    expect(S().session?.name).not.toBe('Alex P.');
    expect(S().addUser({ name: 'Kim O.', email: 'kim@x.demo', role: 'Supervisor', pin: '4321', password: 'secret2' })).toBeNull();
    expect(S().login('kim@x.demo', 'secret2').ok).toBe(true);
    expect(S().badgeLogin(S().users.find((u) => u.name === 'Kim O.')!.badge, '4321').ok).toBe(false);
  });
  it('keeps admin user management locked on', () => {
    S().togglePermission('Admin', 'users.manage');
    expect(S().roles.Admin).toContain('users.manage');
    S().togglePermission('Supervisor', 'reports.export');
    expect(S().roles.Supervisor).toContain('reports.export');
  });
});

describe('picker sign-in', () => {
  it('signs in by employee ID and PIN, and remembers recent IDs', () => {
    useStore.setState({ user: null, recent: [] });
    expect(S().badgeLogin('9999', '1234')).toEqual({ ok: false, error: 'No employee with ID 9999.' });
    expect(S().badgeLogin('2001', '1234').ok).toBe(false); // supervisor
    expect(S().badgeLogin('1001', '1234').ok).toBe(true);
    expect(S().user).toBe('Priya S.');
    expect(S().recent[0]).toBe('1001');
  });
  it('locks the iPad after five wrong PINs', () => {
    useStore.setState({ user: null, failed: 0, lockedUntil: 0 });
    for (let i = 0; i < 4; i++) expect(S().badgeLogin('1002', '0000').ok).toBe(false);
    const r = S().badgeLogin('1002', '0000');
    expect(r.ok || r.error).toMatch(/locked for 60 seconds/);
    expect(S().badgeLogin('1002', '1234').ok).toBe(false); // still locked
  });
});
