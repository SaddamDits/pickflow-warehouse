'use client';

import { type CSSProperties } from 'react';
import { Chip, Panel, Segmented } from '@/components/ui';
import { HOURS, PERIODS, RUN_INFO, RUNS, RUN_TOTALS, ZONES, ZONE_MINUTES, ZONE_TOTALS } from '@/lib/data';
import { cph, fmtMinutes, reportRows, teamBenchmark, type ReportRow } from '@/lib/logic';
import { type Period, useCan, useStore } from '@/lib/store';
import type { RunCode, ZoneCode } from '@/lib/types';

const PERIOD_OPTS = Object.entries(PERIODS).map(([k, v]) => [k as Period, v.label] as const);
const fmt = (n: number) => Math.round(n).toLocaleString('en-AU');

/** Round up to a 1/2/5 × 10ⁿ step. */
const niceStep = (x: number) => {
  const p = 10 ** Math.floor(Math.log10(Math.max(x, 1)));
  return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= x) ?? 10 * p;
};

function ReportKpis({ rows, period, bench }: { rows: ReportRow[]; period: Period; bench: number }) {
  const cartons = rows.reduce((a, r) => a + r.cartons, 0);
  const minutes = rows.reduce((a, r) => a + r.activeMin, 0);
  const orders = rows.reduce((a, r) => a + r.orders, 0);
  const disc = rows.reduce((a, r) => a + r.discrepancies, 0);
  const rate = cph(cartons, minutes);
  return (
    <div className="kpi-4">
      <div className="kpi">
        <div className="k-label">Cartons picked</div>
        <div className="k-val num">{fmt(cartons)}</div>
        <div className="k-sub">{PERIODS[period].label.toLowerCase()} · all pickers</div>
      </div>
      <div className="kpi">
        <div className="k-label">Team CTN/hr</div>
        <div className="k-val num">{rate.toFixed(1)}</div>
        <div className="k-sub">
          benchmark {bench.toFixed(1)} · <span className={rate >= bench ? 'delta-up' : 'delta-down'}>{rate >= bench ? 'on target' : 'below'}</span>
        </div>
      </div>
      <div className="kpi">
        <div className="k-label">Orders picked</div>
        <div className="k-val num">{fmt(orders)}</div>
        <div className="k-sub">{fmtMinutes(minutes)} active · {(minutes / Math.max(orders, 1)).toFixed(1)} min per order</div>
      </div>
      <div className="kpi">
        <div className="k-label">Discrepancies</div>
        <div className="k-val num">{fmt(disc)}</div>
        <div className="k-sub">{((disc / Math.max(orders, 1)) * 100).toFixed(1)}% of orders</div>
      </div>
    </div>
  );
}

function PickerTable({ rows, period, bench }: { rows: ReportRow[]; period: Period; bench: number }) {
  return (
    <Panel title="By picker" sub="Sorted by cartons per hour" flush>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Picker</th>
              <th className="r">Cartons</th>
              <th className="r">Orders</th>
              <th className="r">Tasks</th>
              <th className="r">Active time</th>
              <th className="r">Avg / order</th>
              <th className="r">Avg gap</th>
              <th className="r">CTN/hr</th>
              <th>Benchmark</th>
              <th className="r">vs {PERIODS[period].prev}</th>
              <th className="r">Discrep.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td><strong>{r.name}</strong></td>
                <td className="r num">{fmt(r.cartons)}</td>
                <td className="r num">{fmt(r.orders)}</td>
                <td className="r num">{fmt(r.tasks)}</td>
                <td className="r num">{fmtMinutes(r.activeMin)}</td>
                <td className="r num">{r.avgOrderMin.toFixed(1)} min</td>
                <td className="r num">{r.gapMin.toFixed(1)} min</td>
                <td className="r num"><strong>{r.cph.toFixed(1)}</strong></td>
                <td>
                  <Chip tone={r.cph >= bench ? 'good' : 'warn'}>{r.cph >= bench ? 'On target' : 'Below'}</Chip>
                </td>
                <td className={`r num ${r.delta >= 0 ? 'delta-up' : 'delta-down'}`}>
                  {r.delta >= 0 ? '▲' : '▼'} {Math.abs(r.delta * 100).toFixed(0)}%
                </td>
                <td className="r num">{r.discrepancies}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function CphBenchmarkChart({ rows, bench }: { rows: ReportRow[]; bench: number }) {
  const max = Math.max(60, ...rows.map((r) => r.cph)) * 1.05;
  return (
    <Panel title="CTN/hr vs benchmark" sub={`Team benchmark ${bench.toFixed(1)} CTN/hr, weighted from the zone benchmarks in Admin`}>
      <div className="bench">
        {rows.map((r) => (
          <div className="bench-row" key={r.name}>
            <span>{r.name}</span>
            <div className="bench-track" data-tip={`${r.name}: ${r.cph.toFixed(1)} CTN/hr (benchmark ${bench.toFixed(1)})`}>
              <div className={`bench-fill ${r.cph < bench ? 'below' : ''}`} style={{ width: `${(r.cph / max) * 100}%` }} />
              <div className="bench-mark" style={{ left: `${(bench / max) * 100}%` }} aria-hidden />
            </div>
            <span className="num r" style={{ textAlign: 'right' }}>{r.cph.toFixed(1)}</span>
          </div>
        ))}
      </div>
      <div className="legend">
        <span><i style={{ background: 'var(--accent)' }} /> On target</span>
        <span><i style={{ background: 'var(--warn)' }} /> Below benchmark</span>
        <span><i className="line" /> Benchmark ({bench.toFixed(1)})</span>
      </div>
    </Panel>
  );
}

function HourColumns({ mult }: { mult: number }) {
  const data = HOURS.map(([h, v]) => [h, Math.round(v * mult)] as const);
  const step = niceStep(Math.max(...data.map((d) => d[1])) / 2);
  const top = step * 2;
  return (
    <Panel title="Cartons by hour" sub={mult > 1 ? 'Total for the period, by hour of day' : 'Today, by hour of day'}>
      <div className="cols">
        {[step, top].map((g) => (
          <div className="gl" key={g} style={{ bottom: `${(g / top) * 100}%` }} aria-hidden>
            <span className="num">{fmt(g)}</span>
          </div>
        ))}
        {data.map(([h, v]) => (
          <div className="col" key={h} data-tip={`${h}:00–${h}:59 · ${fmt(v)} CTN`}>
            <span style={{ height: `${(v / top) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="col-labels" aria-hidden>
        {data.map(([h]) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </Panel>
  );
}

function RunPanel({ mult }: { mult: number }) {
  const runs = Object.keys(RUN_TOTALS) as RunCode[];
  const max = Math.max(...runs.map((r) => RUN_TOTALS[r]));
  const orders: Record<RunCode, number> = { R1: 19, R2: 18, R3: 15, R4: 14 };
  const onTime: Record<RunCode, number> = { R1: 100, R2: 100, R3: 96, R4: 92 };
  return (
    <Panel title="By delivery run" sub="Cartons, orders and on-time departures">
      <div className="hbar">
        {runs.map((r) => (
          <div key={r} className="stack" style={{ gap: 4 }}>
            <div className="hbar-row" style={{ gridTemplateColumns: '110px minmax(0,1fr) 54px' }}>
              <span>{RUNS[r]}</span>
              <div className="hbar-track" style={{ '--bc': `var(${RUN_INFO[r].color})` } as CSSProperties} data-tip={`${RUNS[r]}: ${fmt(RUN_TOTALS[r] * mult)} CTN`}>
                <span style={{ width: `${(RUN_TOTALS[r] / max) * 100}%` }} />
              </div>
              <span className="num" style={{ textAlign: 'right' }}>{fmt(RUN_TOTALS[r] * mult)}</span>
            </div>
            <div className="row small muted" style={{ paddingLeft: 120, gap: 6 }}>
              <span>{fmt(orders[r] * mult)} orders</span>·<span>{RUN_INFO[r].dock}</span>·
              <Chip tone={onTime[r] === 100 ? 'good' : 'warn'}>{onTime[r]}% on time</Chip>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function ZonePanel({ mult, benchmarks }: { mult: number; benchmarks: Record<ZoneCode, number> }) {
  const zones = Object.keys(ZONE_TOTALS) as ZoneCode[];
  const max = Math.max(...zones.map((z) => ZONE_TOTALS[z]));
  return (
    <Panel title="By zone" sub="Cartons, and CTN/hr against each zone’s benchmark">
      <div className="hbar">
        {zones.map((z) => {
          const rate = cph(ZONE_TOTALS[z], ZONE_MINUTES[z]);
          const ok = rate >= benchmarks[z];
          return (
            <div className="hbar-row zone-row" key={z}>
              <span>{ZONES[z].name}</span>
              <div
                className="hbar-track"
                style={{ '--bc': `var(${ZONES[z].color})` } as CSSProperties}
                data-tip={`${ZONES[z].name}: ${fmt(ZONE_TOTALS[z] * mult)} CTN · ${rate.toFixed(1)} CTN/hr (benchmark ${benchmarks[z]})`}
              >
                <span style={{ width: `${(ZONE_TOTALS[z] / max) * 100}%` }} />
              </div>
              <span className="num" style={{ textAlign: 'right' }}>{fmt(ZONE_TOTALS[z] * mult)}</span>
              <Chip tone={ok ? 'good' : 'warn'}>
                {rate.toFixed(0)}/{benchmarks[z]} hr
              </Chip>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function PeriodCompare({ bench }: { bench: number }) {
  const periods = Object.keys(PERIODS) as Period[];
  const byPeriod = Object.fromEntries(periods.map((p) => [p, reportRows(p)])) as Record<Period, ReportRow[]>;
  const names = byPeriod.today.map((r) => r.name);
  return (
    <Panel title="Compare pickers across periods" sub="CTN/hr and rank in each period" flush>
      <div className="table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Picker</th>
              {periods.map((p) => (
                <th key={p} className="r">{PERIODS[p].label}</th>
              ))}
              <th className="r">Trend</th>
            </tr>
          </thead>
          <tbody>
            {names.map((n) => {
              const vals = periods.map((p) => {
                const rows = byPeriod[p];
                const i = rows.findIndex((r) => r.name === n);
                return { rate: rows[i].cph, rank: i + 1 };
              });
              const trend = vals[0].rate - vals[2].rate;
              return (
                <tr key={n}>
                  <td><strong>{n}</strong></td>
                  {vals.map((v, i) => (
                    <td key={i} className="r num">
                      <span className={v.rate >= bench ? '' : 'delta-down'}>{v.rate.toFixed(1)}</span>{' '}
                      <span className="muted small">#{v.rank}</span>
                    </td>
                  ))}
                  <td className={`r num ${trend >= 0 ? 'delta-up' : 'delta-down'}`}>
                    {trend >= 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ padding: '10px 16px' }}>Trend = today’s CTN/hr minus this month’s. Red figures are below the team benchmark.</p>
    </Panel>
  );
}

export default function ReportsScreen() {
  const period = useStore((s) => s.period);
  const setPeriod = useStore((s) => s.setPeriod);
  const showToast = useStore((s) => s.showToast);
  const benchmarks = useStore((s) => s.benchmarks);
  const bench = teamBenchmark(benchmarks);
  const canExport = useCan('reports.export');
  const rows = reportRows(period);
  const mult = PERIODS[period].mult;
  const exportMsg = (f: string) => () => showToast(`In the full system this downloads the report as ${f}`);

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h2 style={{ fontSize: "1.6rem" }}>Picker productivity</h2>
          <p className="lede">Cartons per active hour, against the benchmark.</p>
        </div>
        <div className="row">
          <Segmented options={PERIOD_OPTS} value={period} onChange={setPeriod} label="Period" />
          <span className="row" data-tip={canExport ? undefined : 'Exports need the “Export Excel / PDF” permission'}>
            <button type="button" className="btn" disabled={!canExport} onClick={exportMsg('Excel (.xlsx)')}>Export Excel</button>
            <button type="button" className="btn" disabled={!canExport} onClick={exportMsg('PDF')}>Export PDF</button>
          </span>
        </div>
      </div>

      <ReportKpis rows={rows} period={period} bench={bench} />
      <div className="stack">
        <PickerTable rows={rows} period={period} bench={bench} />
        <PeriodCompare bench={bench} />
        <div className="grid-2">
          <CphBenchmarkChart rows={rows} bench={bench} />
          <HourColumns mult={mult} />
        </div>
        <div className="grid-2">
          <ZonePanel mult={mult} benchmarks={benchmarks} />
          <RunPanel mult={mult} />
        </div>
        <div className="callout">
          <h3>How time is measured</h3>
          <ul>
            <li>The clock starts when a picker taps <strong>Start</strong> on a task and stops at <strong>Finish</strong>.</li>
            <li>Paused time and time between tasks are excluded, so CTN/hr = cartons ÷ active hours.</li>
            <li>Avg gap is the average time between finishing one task and starting the next. Avg / order = active minutes ÷ orders.</li>
            <li>Everything is counted in cartons (CTN). Units are only used when sending quantities to the ERP, using each product’s units per carton.</li>
            <li>The team benchmark is weighted from the zone benchmarks set in Admin, by where the cartons were picked.</li>
            <li>Each pick is an audit event with a timestamp, so every figure can be traced back to the scans.</li>
          </ul>
        </div>
      </div>
    </main>
  );
}
