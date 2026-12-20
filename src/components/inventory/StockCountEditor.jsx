import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Save, Lock, ClipboardCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useInventory } from '../../context/InventoryContext.jsx';
import { buildCountRows, countKey, previousPeriod, stockAdjustments } from '../../services/ledger.js';
import { formatDate, monthLabel, number, round, timeIST } from '../../utils/dates.js';
import { Badge, Button, ConfirmDialog, DataTable, EmptyState, ErrorMessage } from '../common/UI.jsx';

function Difference({ value }) {
  if (value == null) return <span className="muted-cell">—</span>;
  const tone = value < 0 ? 'shortage-text' : value > 0 ? 'excess-text' : 'matched-text';
  return <span className={tone}>{value > 0 ? '+' : ''}{number(value)}</span>;
}
export default function StockCountEditor({ kind, period, category }) {
  const { state, run } = useInventory();
  const { admin } = useAuth();
  const key = countKey(kind, period, category);
  const finalized = state.counts.find(c => c.key === key);
  const draft = state.drafts[key];
  const [entries, setEntries] = useState(() => draft?.entries || {});
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const rows = useMemo(() => finalized?.rows || buildCountRows(state, kind, period, category), [state, kind, period, category, finalized]);
  const previous = previousPeriod(kind, period);
  const previousFinal = state.counts.some(c => c.key === countKey(kind, previous, category));
  const completed = rows.filter(r => finalized || (entries[r.itemId]?.actual !== '' && entries[r.itemId]?.actual != null)).length;
  const update = (id, field, value) => setEntries(old => ({ ...old, [id]: { ...old[id], [field]: value } }));
  function save(isFinal) {
    setError('');
    try {
      run('saveCount', [{ kind, period, category, entries }, isFinal],
        isFinal ? 'Stock count finalized and locked.' : 'Count draft saved.');
      setConfirm(false);
    } catch (err) { setError(err.message); setConfirm(false); }
  }
  const cols = [
    { key: 'itemId', label: 'Item ID', className: 'muted-cell' },
    { key: 'name', label: 'Item name', render: r => <strong>{r.name}</strong> },
    ...(kind === 'daily' ? [{ key: 'unit', label: 'Unit' }] : []),
    { key: 'opening', label: 'Opening', render: r => number(r.opening) },
    { key: 'incoming', label: kind === 'monthly' ? 'Purchased' : 'Stock IN', render: r => number(r.incoming) },
    ...(kind === 'monthly' ? [
      { key: 'damaged', label: 'Damaged', render: r => number(r.damaged) },
      { key: 'lost', label: 'Lost', render: r => number(r.lost) },
      { key: 'issued', label: 'On issue', render: r => number(r.issued) }
    ] : [
      ...(rows.some(r => stockAdjustments(r) !== 0) ? [{ key: 'adjustments', label: 'Stock adjustments', render: r => number(stockAdjustments(r)) }] : []),
      { key: 'consumption', label: 'Used', render: r => number(r.consumption) },
      { key: 'wastage', label: 'Wastage', render: r => number(r.wastage) }
    ]),
    { key: 'expected', label: 'Expected closing', render: r => <strong>{number(r.expected)}</strong> },
    { key: 'actual', label: 'Physical stock', render: r => finalized ? number(r.actual) :
      <input className="control count-input" type="number" min={kind === 'monthly' ? r.issued : 0} step="0.001"
        aria-label={`Physical stock for ${r.name}`} placeholder="Enter" value={entries[r.itemId]?.actual ?? ''}
        onChange={e => update(r.itemId, 'actual', e.target.value)}/> },
    { key: 'difference', label: 'Difference', render: r => {
      const v = finalized ? r.difference : entries[r.itemId]?.actual;
      return <Difference value={v === '' || v == null ? null : finalized ? v : round(Number(v) - r.expected)}/>;
    } },
    { key: 'remarks', label: 'Remarks', render: r => finalized ? r.remarks || '—' :
      <input className="control remarks-input" aria-label={`Remarks for ${r.name}`} value={entries[r.itemId]?.remarks || ''}
        maxLength={300} placeholder="Optional" onChange={e => update(r.itemId, 'remarks', e.target.value)}/> },
    { key: 'countedBy', label: 'Counted by', render: () => finalized?.countedBy || admin.name },
    { key: 'status', label: 'Status', render: r => <Badge>{finalized ? 'Finalized' : entries[r.itemId]?.actual !== '' &&
      entries[r.itemId]?.actual != null ? 'Draft' : 'Pending'}</Badge> }
  ];
  return <section className="panel count-panel">
    <div className="panel-heading"><div><h2>{kind === 'monthly' ? monthLabel(period) : formatDate(period)} · {category}</h2>
      <p>{completed} of {rows.length} items counted</p></div><Badge>{finalized ? 'Finalized' : draft ? 'Draft' : 'Pending'}</Badge></div>
    {!previousFinal && !finalized && <div className="notice notice-warning count-notice"><AlertTriangle size={18}/>
      <span>The previous {kind === 'monthly' ? 'month' : 'day'} is not finalized. Opening stock uses the recorded ledger balance. Review it before finalizing.</span></div>}
    {kind === 'monthly' && !finalized && <div className="notice count-notice"><ClipboardCheck size={18}/>
      <span>Physical stock includes items on issue. The “On issue” column shows quantities temporarily away from the venue.</span></div>}
    {finalized && <div className="notice notice-success count-notice"><Lock size={18}/>
      <span>Finalized by {finalized.finalizedBy} on {formatDate(finalized.finalizedAt)} at {timeIST(finalized.finalizedAt)}. This record is locked.</span></div>}
    <DataTable className="desktop-count-table" columns={cols} rows={rows} rowKey={r => r.itemId} emptyText="No inventory items are available for this period."/>
    <div className="mobile-count-cards">{!rows.length && <EmptyState/>}{rows.map(r => {
      const actual = finalized ? r.actual : entries[r.itemId]?.actual;
      const hasActual = actual !== '' && actual != null;
      const difference = finalized ? r.difference : hasActual ? round(Number(actual) - r.expected) : null;
      return <article className="mobile-stock-card" key={r.itemId}>
        <div className="mobile-card-heading"><div><strong>{r.name}</strong><small>{r.itemId} · {r.unit}</small></div>
          <Badge>{finalized ? 'Finalized' : hasActual ? 'Draft' : 'Pending'}</Badge></div>
        <div className="mobile-stock-values">
          {[['Opening',r.opening],['Stock IN',r.incoming],
            ...(kind === 'monthly' ? [['Damage',r.damaged],['Lost',r.lost],['On issue',r.issued]] :
              [...(stockAdjustments(r) ? [['Stock adjustments',stockAdjustments(r)]] : []),['Used',r.consumption],['Wastage',r.wastage]]),['Expected closing',r.expected]].map(([label,value]) =>
              <div key={label}><span>{label}</span><strong>{number(value)}</strong></div>)}
        </div>
        <div className="mobile-count-inputs">
          <label className="field"><span className="field-label">Physical stock</span>{finalized ? <strong>{number(r.actual)}</strong> :
            <input className="control" type="number" min={kind === 'monthly' ? r.issued : 0} step="0.001" placeholder="Enter"
              aria-label={`Physical stock for ${r.name}`} value={actual ?? ''} onChange={e => update(r.itemId, 'actual', e.target.value)}/>}</label>
          <div className="field"><span className="field-label">Difference</span><Difference value={difference}/></div>
          <label className="field full-width"><span className="field-label">Remarks</span>{finalized ? <span>{r.remarks || '—'}</span> :
            <input className="control" aria-label={`Remarks for ${r.name}`} value={entries[r.itemId]?.remarks || ''} maxLength={300}
              onChange={e => update(r.itemId, 'remarks', e.target.value)}/>}</label>
        </div>
      </article>;
    })}</div>
    <div className="count-bottom"><div><ErrorMessage>{error}</ErrorMessage>
      {!finalized && <p className="muted-cell">Finalization records any differences as stock adjustments.</p>}</div>
      {!finalized && <div className="heading-actions"><Button variant="secondary" onClick={() => save(false)}><Save size={17}/> Save draft</Button>
        <Button onClick={() => setConfirm(true)}><CheckCircle2 size={17}/> Finalize {kind === 'monthly' ? 'monthly' : 'daily'} stock</Button></div>}
    </div>
    {confirm && <ConfirmDialog title="Finalize this stock count?" confirmLabel="Finalize stock" onClose={() => setConfirm(false)} onConfirm={() => save(true)}>
      <p>All physical quantities must be entered. Differences will be recorded as adjustments and this count will be locked.</p>
    </ConfirmDialog>}
  </section>;
}
