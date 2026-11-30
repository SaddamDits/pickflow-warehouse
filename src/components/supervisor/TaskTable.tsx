'use client';

import { Lock } from 'lucide-react';
import { Chip, Panel, ProgressBar, STATUS_META, StatusChip } from '@/components/ui';
import { METHOD_LABEL, RUNS } from '@/lib/data';
import { useCan, useStore } from '@/lib/store';
import type { BoardTask } from '@/lib/types';
import { matchesFilter } from './KpiRow';

export default function TaskTable({ rows }: { rows: BoardTask[] }) {
  const filter = useStore((s) => s.filter);
  const urgent = useStore((s) => s.urgent);
  const order = useStore((s) => s.boardOrder);
  const users = useStore((s) => s.users);
  const tasks = useStore((s) => s.tasks);
  const canAssign = useCan('tasks.assign');
  const canCheck = useCan('tasks.check');
  const pickers = users.filter((u) => u.role === 'Picker' && u.active).map((u) => u.name);
  const { moveUp, toggleUrgent, reassign, setFilter, checkTask } = useStore.getState();
  const shown = rows.filter((r) => matchesFilter(r, filter));

  return (
    <Panel
      title="Pick tasks"
      sub={filter === 'all' ? `${rows.length} tasks today` : `Showing ${STATUS_META[filter].label.toLowerCase()} · ${shown.length} of ${rows.length}`}
      actions={filter !== 'all' && <button type="button" className="btn sm" onClick={() => setFilter(filter)}>Show all</button>}
      flush
    >
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Priority</th>
              <th>Task</th>
              <th>Run</th>
              <th>Picker</th>
              <th>Progress</th>
              <th>Status</th>
              <th>Check</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const pos = order.indexOf(r.id);
              return (
                <tr key={r.id} className={urgent[r.id] ? 'urgent' : r.live ? 'live' : ''}>
                  <td>
                    <div className="prio">
                      <button
                        type="button"
                        className="up"
                        onClick={() => moveUp(r.id)}
                        disabled={!canAssign || r.live || pos <= 0}
                        aria-label={`Move ${r.label} up`}
                        data-tip="Move up the queue"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        className={`chip ${urgent[r.id] ? 'solid-bad' : ''}`}
                        onClick={() => toggleUrgent(r.id)}
                        disabled={!canAssign}
                        aria-pressed={!!urgent[r.id]}
                      >
                        URGENT
                      </button>
                    </div>
                  </td>
                  <td>
                    <div className="task-label">
                      {r.label} {r.ubd && <Chip tone="warn" tip="A customer on this task needs use-by dates">UBD</Chip>}
                    </div>
                    <div className="task-meta">
                      {METHOD_LABEL[r.method]} · {r.orders} order{r.orders === 1 ? '' : 's'}
                    </div>
                  </td>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>{r.run ? RUNS[r.run] : '–'}</td>
                  <td>
                    {r.live && (() => {
                      const lease = tasks.find((t) => t.id === r.id)?.lease;
                      return lease ? (
                        <span className="row" style={{ flexWrap: 'nowrap', gap: 6, whiteSpace: 'nowrap' }}>
                          {r.picker} <Chip tone="info" tip={`Locked to ${lease.device} while picking`}><Lock className="icon" style={{ width: 12 }} /> {lease.device}</Chip>
                        </span>
                      ) : null;
                    })()}
                    {r.live && tasks.find((t) => t.id === r.id)?.lease ? null : !canAssign ? (
                      <span>{r.picker || <span className="muted">Unassigned</span>}</span>
                    ) : (
                      <select
                        value={r.picker}
                        onChange={(e) => reassign(r.id, e.target.value)}
                        aria-label={`Picker for ${r.label}`}
                      >
                        <option value="">Unassigned</option>
                        {[...pickers, ...(r.picker && !pickers.includes(r.picker) ? [r.picker] : [])].map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>
                    <div className="prog-cell">
                      <ProgressBar
                        value={r.picked}
                        max={r.cartons}
                        tone={r.status === 'completed' ? 'good' : r.status === 'discrepancy' ? 'bad' : undefined}
                        label={`${r.label} progress`}
                      />
                      <span className="num small" style={{ whiteSpace: 'nowrap' }}>
                        {r.picked}/{r.cartons}
                      </span>
                    </div>
                  </td>
                  <td>
                    <StatusChip status={r.status} />
                  </td>
                  <td>
                    {canCheck && r.status === 'awaiting_check' && (
                      <button type="button" className="btn sm primary" onClick={() => checkTask(r.id)}>
                        ✓ Checked
                      </button>
                    )}
                    {canCheck && r.status === 'discrepancy' && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => checkTask(r.id)}
                        data-tip="Approve with the discrepancies noted. The ERP order is updated with the actual quantities."
                      >
                        Approve
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!shown.length && (
              <tr>
                <td colSpan={7} className="empty">
                  No tasks with this status.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
