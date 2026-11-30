'use client';

import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { Chip, Panel, Switch, ZoneChip } from '@/components/ui';
import { PRODUCTS, ZONES, ZONE_TEMPS } from '@/lib/data';
import { teamBenchmark } from '@/lib/logic';
import { useStore } from '@/lib/store';
import type { ZoneCode } from '@/lib/types';

function Benchmarks() {
  const benchmarks = useStore((s) => s.benchmarks);
  const setBenchmark = useStore((s) => s.setBenchmark);
  return (
    <Panel title="Zone benchmarks" sub={`Target cartons per active hour · team benchmark ${teamBenchmark(benchmarks).toFixed(1)}`}>
      <div className="bench-inputs">
        {(Object.keys(benchmarks) as ZoneCode[]).map((z) => (
          <label key={z}>
            <ZoneChip zone={z} />
            <span className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="input num" type="number" min={0} inputMode="numeric" value={benchmarks[z]} onChange={(e) => setBenchmark(z, Number(e.target.value))} aria-label={`${ZONES[z].name} benchmark`} />
              <span className="small muted">CTN/hr</span>
            </span>
          </label>
        ))}
      </div>
    </Panel>
  );
}

function Locations() {
  const locations = useStore((s) => s.locations);
  const { addLocation, toggleLocation } = useStore.getState();
  const [code, setCode] = useState('');
  const [zone, setZone] = useState<ZoneCode>('FZ');
  const slotted = Object.fromEntries(Object.values(PRODUCTS).map((p) => [p.location, p.name]));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (addLocation(code, zone)) setCode('');
  };
  return (
    <Panel title="Warehouse locations" sub="Pick faces by zone · the walk sequence follows location order" flush>
      <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
        <table className="tbl">
          <thead><tr><th>Location</th><th>Zone</th><th>Temp.</th><th>Product</th><th>Active</th></tr></thead>
          <tbody>
            {[...locations].sort((a, b) => a.code.localeCompare(b.code)).map((l) => (
              <tr key={l.code} className={l.active ? '' : 'inactive'}>
                <td className="mono">{l.code}</td>
                <td><ZoneChip zone={l.zone} /></td>
                <td className="small muted">{ZONE_TEMPS[l.zone]}</td>
                <td className="small">{slotted[l.code] ?? <span className="muted">Empty</span>}</td>
                <td><Switch checked={l.active} onChange={() => toggleLocation(l.code)} label={`${l.code} active`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form className="form-row" onSubmit={submit}>
        <input className="input mono" placeholder="FZ-04-A1" value={code} onChange={(e) => setCode(e.target.value)} aria-label="New location code" />
        <select className="input" value={zone} onChange={(e) => setZone(e.target.value as ZoneCode)} aria-label="Zone">
          {(Object.keys(ZONES) as ZoneCode[]).map((z) => <option key={z} value={z}>{ZONES[z].name}</option>)}
        </select>
        <button type="submit" className="btn primary" disabled={!code.trim()}>Add location</button>
      </form>
    </Panel>
  );
}

function Uom() {
  return (
    <Panel title="Units of measure" sub="Pickers count cartons (CTN). The ERP receives units = CTN × units per carton." flush>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>Code</th><th>Product</th><th className="r">Units/CTN</th><th>Barcode</th><th>UBD</th></tr></thead>
          <tbody>
            {Object.entries(PRODUCTS).map(([code, p]) => (
              <tr key={code}>
                <td className="mono">{code}</td>
                <td>{p.name}</td>
                <td className="r num">{p.unitsPerCarton}</td>
                <td className="mono small">{p.barcode}</td>
                <td>{p.ubd ? <Chip tone="warn">Perishable</Chip> : <span className="muted">–</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function UbdCustomers() {
  const customers = useStore((s) => s.customers);
  return (
    <Panel title="Use-by date customers" sub="Pulled from the ERP (source of truth)" actions={<Link className="btn sm" href="/erp">Edit in ERP</Link>} flush>
      {Object.entries(customers).map(([code, c]) => (
        <div className="sw-row" key={code}>
          <div className="grow"><strong>{c.name}</strong><div className="small muted mono">{code}</div></div>
          {c.ubdRequired ? <Chip tone="warn">UBD required</Chip> : <Chip>Not required</Chip>}
        </div>
      ))}
    </Panel>
  );
}

export default function SettingsScreen() {
  return (
    <main className="page">
      <div className="cols-2">
        <div>
          <Benchmarks />
          <Uom />
        </div>
        <div>
          <UbdCustomers />
          <Locations />
        </div>
      </div>
    </main>
  );
}
