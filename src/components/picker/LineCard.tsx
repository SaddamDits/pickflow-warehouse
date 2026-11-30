'use client';

import { Chip, ZoneChip } from '@/components/ui';
import { PRODUCTS } from '@/lib/data';
import { needsUbd } from '@/lib/logic';
import { useStore } from '@/lib/store';
import type { PickTask } from '@/lib/types';
import { useState } from 'react';
import UbdBlock from './UbdBlock';

/** Barcode field: Bluetooth scanners type into it and press Enter; the button triggers a scan. */
function ScanForm({ onScan, label }: { onScan: (code: string) => void; label: string }) {
  const [code, setCode] = useState('');
  return (
    <form
      className="row"
      style={{ flexWrap: 'nowrap', flex: '1 1 260px' }}
      onSubmit={(e) => {
        e.preventDefault();
        onScan(code);
        setCode('');
      }}
    >
      <input
        className="input mono"
        style={{ flex: 1, minWidth: 0, minHeight: 56 }}
        inputMode="numeric"
        placeholder="Barcode"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        aria-label="Barcode"
      />
      <button type="submit" className="btn touch primary">{label}</button>
    </form>
  );
}

export default function LineCard({ task }: { task: PickTask }) {
  const scanErr = useStore((s) => s.scanErr);
  const badScan = useStore((s) => s.badScan);
  const customers = useStore((s) => s.customers);
  const stockAll = useStore((s) => s.stock);
  const { scanBarcode, setQty, confirm, editLine, next, openSheet, resume } = useStore.getState();

  const line = task.lines[task.idx];
  const p = PRODUCTS[line.code];
  const showSplit = task.method !== 'order' || line.split.length > 1;
  const over = line.qty - line.req;
  const short = line.req - line.qty;
  const paused = task.status === 'paused';

  return (
    <section className="linecard" aria-label={`Line ${task.idx + 1}`}>
      {paused && (
        <div className="paused-overlay">
          <h3>Task paused</h3>
          <p className="muted">The timer is stopped. Paused time doesn’t count towards your CTN/hr.</p>
          <button type="button" className="btn lg primary" onClick={resume}>
            Resume picking
          </button>
        </div>
      )}

      <div className="row">
        <ZoneChip zone={p.zone} />
        <span className="muted small">
          Line {task.idx + 1} of {task.lines.length}
        </span>
        <span className="spacer" />
        {line.flags.map((f) => (
          <Chip key={f} tone="bad">
            ⚑ {f}
          </Chip>
        ))}
      </div>

      {(() => {
        const onHand = (stockAll[line.code] ?? 0) + (line.done ? line.picked ?? 0 : 0);
        const low = !line.done && onHand < line.req;
        return (
          <>
            <div className="lc-top">
              <div className="lc-where">
                <div className="muted small">Go to location</div>
                <div className="loc">{p.location}</div>
                <div className="prodname">{p.name}</div>
                <div className="muted small mono">
                  {line.code} · {p.barcode} · {p.unitsPerCarton} units/CTN
                </div>
              </div>
              <div className={`lc-qty ${line.done ? 'done' : ''}`}>
                <span className="muted small">{line.done ? 'Picked' : 'CTN required'}</span>
                <span className="qty num">{line.done ? `${line.picked}/${line.req}` : line.req}</span>
                <span className="small">= {(line.done ? line.picked ?? 0 : line.req) * p.unitsPerCarton} units</span>
                <Chip tone={low ? 'warn' : 'neutral'} tip="Stock on hand from the ERP at the last sync">
                  {onHand} CTN in stock
                </Chip>
              </div>
            </div>
            {low && <span className="note warn">Only {onHand} in stock for {line.req} required · check the location</span>}
          </>
        );
      })()}

      {showSplit && (
        <div className="table-wrap">
          <table className="splittbl">
            <caption className="sr-only">Split by customer</caption>
            <thead>
              <tr>
                <th>Split by customer</th>
                <th>Order</th>
                <th className="r">CTN</th>
              </tr>
            </thead>
            <tbody>
              {line.split.map((s) => (
                <tr key={s.orderNo}>
                  <td>
                    {customers[s.customer].name}{' '}
                    {p.ubd && customers[s.customer].ubdRequired && <Chip tone="warn">UBD</Chip>}
                  </td>
                  <td className="mono small">{s.orderNo}</td>
                  <td className="r num">{s.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {line.done ? (
        <>
          <div className={`note ${line.flags.length ? 'warn' : 'good'}`}>
            ✓ Picked {line.picked} of {line.req} CTN
            {line.manual ? ' · confirmed manually (not scanned)' : ' · scanned'}
          </div>
          <UbdBlock line={line} />
          <div className="actions">
            <button type="button" className="btn lg" onClick={editLine}>
              Edit line
            </button>
            <button type="button" className="btn lg primary" onClick={next}>
              Next line ›
            </button>
          </div>
        </>
      ) : (
        <>
          <div className={`scanbox ${scanErr ? 'err' : line.scan === 'ok' ? 'ok' : ''}`} aria-live="polite">
            {scanErr ? (
              <>
                <span className="msg">
                  ✕ Wrong product scanned
                  <small>
                    Got {Object.values(PRODUCTS).find((x) => x.barcode === badScan)?.name ?? badScan}. Put it back and scan {p.name}.
                  </small>
                </span>
                <ScanForm onScan={scanBarcode} label="Scan again" />
              </>
            ) : line.scan === 'ok' ? (
              <span className="msg">
                ✓ Barcode matched
                <small className="mono">{p.barcode}</small>
              </span>
            ) : (
              <>
                <span className="msg">
                  Scan a carton barcode
                  <small>Confirms you have the right product.</small>
                </span>
                <ScanForm onScan={scanBarcode} label="Scan" />
              </>
            )}
          </div>

          <div className="qtyrow">
            <div className="stepper" role="group" aria-label="Cartons picked">
              <button type="button" onClick={() => setQty(-1)} disabled={line.qty <= 0} aria-label="One carton fewer">
                −
              </button>
              <output aria-live="polite">{line.qty}</output>
              <button type="button" onClick={() => setQty(1)} aria-label="One carton more">
                +
              </button>
            </div>
            <span className="muted">CTN picked</span>
            {over > 0 && <span className="note bad">Over by {over} · reduce to confirm</span>}
            {short > 0 && <span className="note warn">Short {short} CTN · will be flagged</span>}
          </div>

          {needsUbd(line, customers) && <UbdBlock line={line} />}

          <div className="actions">
            <button type="button" className="btn lg warn" onClick={openSheet}>
              ⚑ Flag issue
            </button>
            <button type="button" className="btn lg primary" onClick={confirm} disabled={over > 0}>
              {line.scan !== 'ok' && '⚠ '}Confirm {line.qty} CTN
            </button>
          </div>
          {line.scan !== 'ok' && <p className="manual-note">Not scanned yet · this will be recorded as a manual confirm</p>}
        </>
      )}
    </section>
  );
}
