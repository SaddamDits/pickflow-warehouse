'use client';

import { Check } from 'lucide-react';
import Image from 'next/image';
import { Chip, Panel, ZoneChip } from '@/components/ui';
import Banner from '@/components/ui/Banner';
import { CUSTOMERS, METHOD_LABEL, PRODUCTS, ZONES } from '@/lib/data';
import { lineHasIssue, routeMetres, taskOrders, taskRequired } from '@/lib/logic';
import { useCan, useStore } from '@/lib/store';
import type { PickMethod } from '@/lib/types';
import WarehouseMap from './WarehouseMap';

const INFO: Record<PickMethod, { img: string; desc: string; best: string }> = {
  order: { img: '/images/trolley.jpg', desc: 'One customer order at a time, in a logical walk sequence: ambient first, then chilled, frozen last.', best: 'Small or urgent orders · simplest to check' },
  run: { img: '/images/warehouse-floor.jpg', desc: 'All orders on one delivery run consolidated into a single walk, with a per-customer split at each pick face.', best: 'Many small orders on the same truck' },
  zone: { img: '/images/chiller.jpg', desc: 'Pickers stay in one zone (freezer, chiller, dairy, dry goods, bakery, general) and pick for many orders.', best: 'Least walking · cold chain stays intact' },
};

export default function PickingMethodsScreen() {
  const method = useStore((s) => s.method);
  const tasks = useStore((s) => s.tasks);
  const setMethod = useStore((s) => s.setMethod);
  const canConfigure = useCan('picking.configure');
  const methods = Object.keys(METHOD_LABEL) as PickMethod[];
  const task = tasks.find((t) => t.method === method);

  return (
    <main className="page">
      <Banner image="/images/warehouse-aisle.jpg" title="Picking methods">
        <p>Management chooses how work is grouped. PickFlow builds the tasks, the pick sequence and the walking route for each method from the same ERP orders.</p>
      </Banner>
      <div className="method-cards" role="radiogroup" aria-label="Picking method" style={{ marginBottom: 16 }}>
        {methods.map((m) => {
          const t = tasks.find((x) => x.method === m);
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              className="method-card"
              onClick={() => (canConfigure ? setMethod(m) : useStore.getState().showToast('Only roles with “Choose picking method” can change this'))}
              style={{ padding: 0, overflow: 'hidden' }}
            >
              <span style={{ position: 'relative', display: 'block', height: 110 }}>
                <Image src={INFO[m].img} alt="" fill sizes="400px" style={{ objectFit: 'cover' }} />
              </span>
              <span style={{ padding: '12px 14px 14px', display: 'grid', gap: 6 }}>
                <span className="h">{METHOD_LABEL[m]}<span className="radio" aria-hidden /></span>
                <span className="small muted">{INFO[m].desc}</span>
                <span className="small"><strong>Best for:</strong> {INFO[m].best}</span>
                {t && (
                  <span className="row small">
                    <Chip>{t.lines.length} stops</Chip>
                    <Chip>{taskOrders(t)} orders</Chip>
                    <Chip tone="orange">≈ {routeMetres(t.lines.map((l) => PRODUCTS[l.code].location))} m walk</Chip>
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {task && (
        <div className="dash">
          <div className="stack">
            <WarehouseMap stops={task.lines.map((l, i) => ({ code: l.code, state: l.done ? (lineHasIssue(l) ? 'issue' : 'done') : i === task.idx && task.status === 'active' ? 'current' : 'todo' }))} />
          </div>
          <Panel title={task.title} sub={`${METHOD_LABEL[method]} · ${taskRequired(task)} CTN · allocated to ${task.assignee}`} flush>
            <ol className="steps" style={{ listStyle: 'none', padding: 0, gap: 0 }}>
              {task.lines.map((l, i) => {
                const p = PRODUCTS[l.code];
                return (
                  <li key={l.code} className="pk-row">
                    <span className={`li-st ${l.done ? 'ok' : ''}`}>{l.done ? <Check className="icon" style={{ width: 14 }} /> : i + 1}</span>
                    <div className="grow">
                      <strong>{p.name}</strong>
                      <div className="what mono">{p.location} · {l.req} CTN</div>
                      {l.split.length > 1 && (
                        <div className="what">{l.split.map((s) => `${CUSTOMERS[s.customer].name} ${s.qty}`).join(' · ')}</div>
                      )}
                    </div>
                    <ZoneChip zone={p.zone} />
                  </li>
                );
              })}
            </ol>
          </Panel>
        </div>
      )}

      <Panel title="Compare methods" sub="Same warehouse, different grouping" flush className="" >
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Method</th><th className="r">Stops</th><th className="r">Orders</th><th className="r">Cartons</th><th>Zones visited</th><th className="r">Walk</th></tr></thead>
            <tbody>
              {methods.map((m) => {
                const t = tasks.find((x) => x.method === m)!;
                const zones = [...new Set(t.lines.map((l) => PRODUCTS[l.code].zone))];
                return (
                  <tr key={m} className={m === method ? 'live' : ''}>
                    <td><strong>{METHOD_LABEL[m]}</strong>{m === method && <> <Chip tone="accent">Active</Chip></>}</td>
                    <td className="r num">{t.lines.length}</td>
                    <td className="r num">{taskOrders(t)}</td>
                    <td className="r num">{taskRequired(t)}</td>
                    <td>{zones.map((z) => ZONES[z].name).join(', ')}</td>
                    <td className="r num">{routeMetres(t.lines.map((l) => PRODUCTS[l.code].location))} m</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </main>
  );
}
