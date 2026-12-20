import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Eye } from 'lucide-react';
import DateInput from '../forms/DateInput.jsx';
import { useInventory } from '../../context/InventoryContext.jsx';
import { buildCountRows, stockAdjustments } from '../../services/ledger.js';
import { formatDate, monthLabel, number, round, timeIST } from '../../utils/dates.js';
import { exportCsv } from '../../utils/export.js';
import { Badge, Button, DataTable, IconButton, Modal, PageHeading, Pagination, SearchBox, Select, usePaged } from '../common/UI.jsx';

export function getCountRecords(state, kind) {
  const final = state.counts.filter(c => c.kind === kind);
  const drafts = Object.values(state.drafts).filter(c => c.kind === kind).map(d => ({
    ...d, status: 'Draft', finalizedBy: '', finalizedAt: '',
    rows: buildCountRows(state, kind, d.period, d.category).map(r => {
      const actual = d.entries[r.itemId]?.actual ?? null;
      return { ...r, actual, remarks: d.entries[r.itemId]?.remarks || '',
        difference: actual == null || actual === '' ? null : round(Number(actual) - r.expected) };
    })
  }));
  return [...final, ...drafts].sort((a,b) => b.period.localeCompare(a.period) || a.category.localeCompare(b.category));
}
function total(rows, key) {
  return round(rows.reduce((sum, r) => sum + Number(r[key] || 0), 0));
}
function differenceText(value) {
  if (value == null) return '—';
  return <span className={value < 0 ? 'shortage-text' : value > 0 ? 'excess-text' : 'matched-text'}>
    {value > 0 ? '+' : ''}{number(value)}</span>;
}
export function CountDetails({ record, onClose }) {
  const r = record;
  const cols = [
    { key: 'itemId', label: 'Item ID' }, { key: 'name', label: 'Item' }, { key: 'unit', label: 'Unit' },
    { key: 'opening', label: 'Opening', render: x => number(x.opening) },
    { key: 'incoming', label: 'Stock IN', render: x => number(x.incoming) },
    ...(r.kind === 'monthly' ? [{ key: 'damaged', label: 'Damage' }, { key: 'lost', label: 'Lost' }, { key: 'issued', label: 'On issue' }] :
      [{ key: 'adjustments', label: 'Stock adjustments', render: x => number(stockAdjustments(x)) },
       { key: 'consumption', label: 'Used' }, { key: 'wastage', label: 'Wastage' }]),
    { key: 'expected', label: 'Expected' }, { key: 'actual', label: 'Physical', render: x => x.actual == null ? '—' : number(Number(x.actual)) },
    { key: 'difference', label: 'Difference', render: x => differenceText(x.difference) }, { key: 'remarks', label: 'Remarks', render: x => x.remarks || '—' }
  ];
  return <Modal title="Stock count details" subtitle={r.kind === 'monthly' ? monthLabel(r.period) : formatDate(r.period)} onClose={onClose} wide>
    <div className="modal-body space-y-5">
      <div className="detail-grid">
        <div><span>Category</span><strong>{r.category}</strong></div><div><span>Counted by</span><strong>{r.countedBy}</strong></div>
        <div><span>Status</span><Badge>{r.status}</Badge></div>
        {r.finalizedAt && <><div><span>Finalized by</span><strong>{r.finalizedBy}</strong></div>
          <div><span>Finalized at</span><strong>{formatDate(r.finalizedAt)} · {timeIST(r.finalizedAt)}</strong></div></>}
      </div>
      <DataTable columns={cols} rows={r.rows} rowKey={x => x.itemId}/>
    </div>
    {r.status === 'Draft' && <div className="modal-actions"><Link className="btn btn-primary" onClick={onClose}
      to={r.kind === 'monthly' ? `/banquet/monthly-count?period=${r.period}` :
        `/kitchen/daily-count?period=${r.period}&category=${encodeURIComponent(r.category)}`}>Continue draft</Link></div>}
  </Modal>;
}
export default function CountHistory({ kind }) {
  const { state } = useInventory();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All categories');
  const [admin, setAdmin] = useState('All admins');
  const [status, setStatus] = useState('All statuses');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selected, setSelected] = useState(null);
  const records = useMemo(() => getCountRecords(state, kind), [state, kind]);
  const filtered = records.filter(r => {
    const date = kind === 'monthly' ? r.period + '-01' : r.period;
    return (category === 'All categories' || r.category === category) && (admin === 'All admins' || r.countedBy === admin || r.finalizedBy === admin) &&
      (status === 'All statuses' || r.status === status) && (!from || date >= from) && (!to || date <= to) &&
      [r.period, r.kind === 'monthly' ? monthLabel(r.period) : '', r.category, r.countedBy, r.finalizedBy,
        ...r.rows.map(x => x.name)].join(' ').toLowerCase().includes(search.toLowerCase());
  });
  const rows = kind === 'monthly' ? filtered.map(r => ({ ...r, id: r.key, opening: total(r.rows, 'opening'),
    incoming: total(r.rows, 'incoming'), losses: total(r.rows, 'damaged') + total(r.rows, 'lost'),
    expected: total(r.rows, 'expected'), actual: r.rows.every(x => x.actual != null) ? total(r.rows, 'actual') : null,
    difference: r.rows.every(x => x.difference != null) ? total(r.rows, 'difference') : null })) :
    filtered.flatMap(r => r.rows.filter(x => [x.name, r.period, r.category, r.countedBy, r.finalizedBy].join(' ').toLowerCase().includes(search.toLowerCase()))
      .map(x => ({ ...x, id: r.key + ':' + x.itemId, record: r, period: r.period, category: r.category, countedBy: r.countedBy,
        finalizedBy: r.finalizedBy, status: r.status })));
  const paged = usePaged(rows, 12);
  const columns = kind === 'monthly' ? [
    { key: 'period', label: 'Month', render: r => monthLabel(r.period) }, { key: 'opening', label: 'Opening' },
    { key: 'incoming', label: 'Purchased' }, { key: 'losses', label: 'Damage / loss' }, { key: 'expected', label: 'Expected' },
    { key: 'actual', label: 'Physical', render: r => r.actual == null ? '—' : number(r.actual) },
    { key: 'difference', label: 'Difference', render: r => differenceText(r.difference) },
    { key: 'countedBy', label: 'Counted by' }, { key: 'finalizedBy', label: 'Finalized by', render: r => r.finalizedBy || '—' },
    { key: 'finalizedAt', label: 'Finalized date', render: r => formatDate(r.finalizedAt) },
    { key: 'status', label: 'Status', render: r => <Badge>{r.status}</Badge> },
    { key: 'view', label: '', render: r => <IconButton label="View count details" onClick={() => setSelected(r)}><Eye size={17}/></IconButton> }
  ] : [
    { key: 'period', label: 'Date', render: r => formatDate(r.period) }, { key: 'category', label: 'Category' },
    { key: 'name', label: 'Item' }, { key: 'unit', label: 'Unit' }, { key: 'opening', label: 'Opening' },
    { key: 'incoming', label: 'Stock IN' }, { key: 'adjustments', label: 'Stock adjustments', render: r => number(stockAdjustments(r)) },
    { key: 'consumption', label: 'Used' }, { key: 'wastage', label: 'Wastage' },
    { key: 'actual', label: 'Closing', render: r => r.actual == null ? '—' : number(Number(r.actual)) },
    { key: 'difference', label: 'Difference', render: r => differenceText(r.difference) }, { key: 'countedBy', label: 'Counted by' },
    { key: 'finalizedBy', label: 'Finalized by', render: r => r.finalizedBy || '—' },
    { key: 'status', label: 'Status', render: r => <Badge>{r.status}</Badge> },
    { key: 'view', label: '', render: r => <IconButton label="View count details" onClick={() => setSelected(r.record)}><Eye size={17}/></IconButton> }
  ];
  function download() {
    const headers = kind === 'monthly' ? ['Month','Opening','Purchased','Damage / loss','Expected','Physical','Difference','Counted by','Finalized by','Finalized date','Status'] :
      ['Date','Category','Item','Unit','Opening','Stock IN','Stock adjustments','Used','Wastage','Closing','Difference','Counted by','Finalized by','Status'];
    const values = rows.map(r => kind === 'monthly' ? [r.period,r.opening,r.incoming,r.losses,r.expected,r.actual,r.difference,r.countedBy,r.finalizedBy,formatDate(r.finalizedAt),r.status] :
      [formatDate(r.period),r.category,r.name,r.unit,r.opening,r.incoming,stockAdjustments(r),r.consumption,r.wastage,r.actual,r.difference,r.countedBy,r.finalizedBy,r.status]);
    exportCsv(kind + '-stock-history', headers, values);
  }
  return <>
    <PageHeading title={kind === 'monthly' ? 'Monthly stock history' : 'Daily stock history'} subtitle="Review finalized counts and saved drafts.">
      <Button variant="accent" onClick={download}><Download size={17}/> Export CSV</Button>
    </PageHeading>
    <section className="panel table-panel">
      <div className="table-toolbar">
        <SearchBox value={search} onChange={setSearch} placeholder="Search counts or items..."/>
        {kind === 'daily' && <Select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
          {['All categories','Cold Items','Kirana Items'].map(c => <option key={c}>{c}</option>)}</Select>}
        <Select aria-label="Admin" value={admin} onChange={e => setAdmin(e.target.value)}>
          {['All admins', ...new Set(records.flatMap(r => [r.countedBy, r.finalizedBy]).filter(Boolean))].map(a => <option key={a}>{a}</option>)}</Select>
        <Select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}>
          {['All statuses','Finalized','Draft'].map(s => <option key={s}>{s}</option>)}</Select>
        <DateInput className="date-filter" aria-label="From date" value={from} onChange={setFrom}/>
        <DateInput className="date-filter" aria-label="To date" min={from} value={to} onChange={setTo}/>
      </div>
      <DataTable columns={columns} rows={paged.rows}/><Pagination {...paged} total={rows.length}/>
    </section>
    {selected && <CountDetails record={selected} onClose={() => setSelected(null)}/>}
  </>;
}
