'use client';

import { CheckCircle2, Gauge, Lock, MapPin, Package, Snowflake, Truck } from 'lucide-react';
import WarehouseMap from '@/components/picking/WarehouseMap';
import Image from 'next/image';
import { Chip, ProgressBar, StatusChip } from '@/components/ui';
import { METHOD_LABEL, REPORT_BASE, RUN_INFO, RUNS } from '@/lib/data';
import { useNow } from '@/lib/hooks';
import { boardStatus, linesDone, taskNeedsUbd, taskOrders, taskPicked, taskRequired } from '@/lib/logic';
import { useStore } from '@/lib/store';
import type { PickTask, RunCode } from '@/lib/types';

const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' });

function TaskCard({ t }: { t: PickTask }) {
  const customers = useStore((s) => s.customers);
  const openTask = useStore((s) => s.openTask);
  const deviceId = useStore((s) => s.deviceId);
  const now = useNow(5000);
  const picked = taskPicked(t);
  const req = taskRequired(t);
  const lockedElsewhere = !!(t.lease && t.lease.device !== deviceId && now && t.lease.expiresAt > now);
  const action = t.status === 'assigned' ? 'Start picking' : t.status === 'done' ? 'View summary' : 'Resume';
  return (
    <article className="taskcard">
      <div className="row">
        <Chip tone="info">{METHOD_LABEL[t.method]}</Chip>
        <StatusChip status={boardStatus(t)} />
        {taskNeedsUbd(t, customers) && <Chip tone="warn">UBD required</Chip>}
        {lockedElsewhere && <Chip tone="bad"><Lock className="icon" style={{ width: 12 }} /> Open on {t.lease!.device}</Chip>}
      </div>
      <div>
        <h3>{t.title}</h3>
        <p className="muted">{t.sub}</p>
        <p className="muted small num" style={{ marginTop: 4 }}>
          <Truck className="icon" style={{ width: 14, verticalAlign: -2 }} /> {RUNS[t.run]} · {RUN_INFO[t.run].dock} · departs {RUN_INFO[t.run].departs} · {taskOrders(t)} order{taskOrders(t) === 1 ? '' : 's'}
          {t.startedAt > 0 && ` · started ${hm(t.startedAt)}`}
          {t.finishedAt > 0 && ` · finished ${hm(t.finishedAt)}`}
        </p>
      </div>
      <div className="taskcard-foot">
        <span className="num">
          <strong>{picked}</strong> / {req} CTN · {linesDone(t)} of {t.lines.length} lines
        </span>
        <ProgressBar value={picked} max={req} tone={t.status === 'done' ? 'good' : undefined} label="Cartons picked" />
        <button type="button" className={`btn touch ${t.status === 'done' ? '' : 'primary'}`} onClick={() => openTask(t.id)}>
          {action}
        </button>
      </div>
    </article>
  );
}

export default function TaskListScreen() {
  const method = useStore((s) => s.method);
  const tasks = useStore((s) => s.tasks);
  const localTasks = useStore((s) => s.localTasks);
  const user = useStore((s) => s.user);
  const now = useNow(60000);
  const mine = tasks.filter((t) => t.method === method && t.assignee === user).map((t) => localTasks[t.id] ?? t);
  const cartons = mine.reduce((a, t) => a + taskRequired(t), 0);
  const hour = now ? new Date(now).getHours() : 9;
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  // Today so far: shift figures from earlier tasks plus anything picked in this session.
  const base = REPORT_BASE.find((r) => r[0] === user);
  const pickedNow = tasks.filter((t) => t.assignee === user).reduce((a, t) => a + taskPicked(t), 0);
  const doneNow = tasks.filter((t) => t.assignee === user && t.status === 'done').length;
  const todayCtn = (base?.[1] ?? 0) + pickedNow;
  const rate = base ? base[1] / (base[4] / 60) : 0;
  const next = mine.find((t) => t.status !== 'done');
  const runs = Object.keys(RUNS) as RunCode[];
  return (
    <div className="screen">
      <div className="picker-hero">
        <Image src="/images/warehouse-aisle.jpg" alt="" fill sizes="900px" />
        <p className="small">{now ? new Date(now).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : '\u00a0'}</p>
        <h2>{greet}, {user?.split(' ')[0]}</h2>
        <p>
          {mine.length} task{mine.length === 1 ? '' : 's'} · {cartons} CTN · picking {METHOD_LABEL[method].toLowerCase()}
        </p>
      </div>

      <div className="pk-stats">
        <div><Package className="icon" /><span><strong>{todayCtn}</strong><small>CTN picked today</small></span></div>
        <div><Gauge className="icon" /><span><strong>{rate ? rate.toFixed(1) : '–'}</strong><small>CTN/hr today</small></span></div>
        <div><CheckCircle2 className="icon" /><span><strong>{(base?.[3] ?? 0) + doneNow}</strong><small>tasks done</small></span></div>
        <div><Truck className="icon" /><span><strong>{next ? RUN_INFO[next.run].departs : '—'}</strong><small>{next ? `${RUN_INFO[next.run].dock} departs` : 'no truck waiting'}</small></span></div>
      </div>

      <div className="pk-home">
        <div className="stack">
          <h3 className="pk-h">Your tasks</h3>
          {mine.map((t) => (
            <TaskCard key={t.id} t={t} />
          ))}
          {!mine.length && (
            <div className="panel">
              <div className="panel-b" style={{ textAlign: 'center' }}>
                <MapPin className="icon" style={{ width: 32, height: 32, color: 'var(--muted)' }} />
                <h3>No tasks allocated to you right now</h3>
                <p className="muted">Your supervisor allocates tasks from the dashboard. They appear here straight away.</p>
              </div>
            </div>
          )}
          <div className="panel">
            <div className="panel-h"><h2>Shift board</h2><span className="sub">Trucks today</span></div>
            <div className="panel-b flush">
              {runs.map((r) => {
                const mineOnRun = mine.filter((t) => t.run === r);
                return (
                  <div className="pk-row" key={r}>
                    <span className="li-st" style={{ background: `var(${RUN_INFO[r].color})`, color: '#fff' }}>{r.slice(1)}</span>
                    <div className="grow">
                      <strong>{RUNS[r]}</strong>
                      <div className="what">{RUN_INFO[r].dock} · {RUN_INFO[r].driver}</div>
                    </div>
                    <span className="num" style={{ textAlign: 'right' }}>
                      <strong>{RUN_INFO[r].departs}</strong>
                      <br />
                      <span className="small muted">{mineOnRun.length ? `${mineOnRun.length} of your tasks` : '—'}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="stack">
          <h3 className="pk-h">Route preview</h3>
          {next ? (
            <WarehouseMap compact stops={next.lines.map((l, i) => ({ code: l.code, state: l.done ? 'done' : i === next.idx && next.status !== 'assigned' ? 'current' : 'todo' }))} />
          ) : (
            <div className="panel"><div className="panel-b empty">Nothing left to pick. Nice work.</div></div>
          )}
          <div className="callout">
            <strong><Snowflake className="icon" style={{ width: 16, verticalAlign: -3 }} /> Cold chain</strong>
            <span className="small">Pick ambient first, chilled next and frozen last. Keep cold-room doors closed between picks. Picking carries on if Wi-Fi drops inside.</span>
          </div>
          <p className="small muted">
            The picking method (<strong>{METHOD_LABEL[method]}</strong>) is chosen by management.
          </p>
        </div>
      </div>
    </div>
  );
}
