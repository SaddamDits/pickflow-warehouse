'use client';

import { PRODUCTS } from '@/lib/data';
import { cph, fmtDuration, lineHasIssue, taskPicked, taskRequired } from '@/lib/logic';
import { useCurrentTask, useStore } from '@/lib/store';

const clock = (ms: number) => (ms ? new Date(ms).toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }) : '–');

export default function SummaryScreen() {
  const task = useCurrentTask();
  const backToTasks = useStore((s) => s.backToTasks);
  const user = useStore((s) => s.user);
  if (!task) return null;
  const picked = taskPicked(task);
  const issues = task.lines.filter(lineHasIssue);
  const minutes = task.elapsed / 60000;
  const rate = minutes > 0 ? cph(picked, minutes) : 0;
  return (
    <div className="screen">
      <div className="summary">
        <div className="big-check" aria-hidden>✓</div>
        <div>
          <h2 style={{ fontSize: '1.8rem' }}>Task complete</h2>
          <p className="muted">
            {task.title} · sent to the supervisor for {issues.length ? 'review' : 'checking'}
          </p>
        </div>
        <div className="summary-stats">
          <div className="kpi">
            <div className="k-label">Cartons</div>
            <div className="k-val num">
              {picked}
              <span className="muted" style={{ fontSize: '1rem' }}> / {taskRequired(task)}</span>
            </div>
          </div>
          <div className="kpi">
            <div className="k-label">Active time</div>
            <div className="k-val num">{fmtDuration(task.elapsed)}</div>
          </div>
          <div className="kpi">
            <div className="k-label">CTN/hr</div>
            <div className="k-val num">{rate > 999 ? '999+' : Math.round(rate)}</div>
          </div>
          <div className="kpi">
            <div className="k-label">Discrepancies</div>
            <div className="k-val num" style={{ color: issues.length ? 'var(--bad)' : undefined }}>
              {issues.length}
            </div>
          </div>
        </div>
        <p className="muted small num">
          Started {clock(task.startedAt)} · finished {clock(task.finishedAt)} · paused{' '}
          {fmtDuration(Math.max(0, task.finishedAt - task.startedAt - task.elapsed))} · recorded against {user ?? 'picker'}
        </p>
        {issues.length > 0 && (
          <div className="panel" style={{ textAlign: 'left' }}>
            <div className="panel-b stack">
              {issues.map((l) => (
                <div key={l.code} className="row">
                  <strong>{PRODUCTS[l.code].name}</strong>
                  <span className="muted">
                    {l.picked} of {l.req} CTN
                  </span>
                  {l.flags.map((f) => (
                    <span key={f} className="chip bad">
                      ⚑ {f}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
        <div>
          <button type="button" className="btn lg primary" onClick={backToTasks}>
            Back to tasks
          </button>
        </div>
      </div>
    </div>
  );
}
