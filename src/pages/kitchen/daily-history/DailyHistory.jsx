import React, { useMemo, useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { useInventory } from '../../../context/InventoryContext.jsx';
import { KITCHEN_DEPARTMENTS, isKitchenDepartment, departmentCountRows } from '../../../services/departmentLedger.js';
import { formatDate, number, round, timeIST } from '../../../utils/dates.js';
import { exportCsv } from '../../../utils/export.js';
import { Badge, Button, DataTable, ResponsiveDataTable, IconButton, Modal, PageHeading, Pagination, SearchBox, Select, usePaged } from '../../../components/common/UI.jsx';
import DateInput from '../../../components/forms/DateInput.jsx';
import { CentralDailyHistory } from './CentralDailyHistory.jsx';

function Difference({ value }) {
  if (value == null) return <span className="muted-cell">—</span>;
  return <span className={value < 0 ? 'shortage-text' : value > 0 ? 'excess-text' : 'matched-text'}>
    {value > 0 ? '+' : ''}{number(value)}</span>;
}
function recordsFor(state) {
  const finals = state.departmentCounts.filter(c => isKitchenDepartment(c.department));
  const drafts = Object.values(state.departmentDrafts).filter(d => isKitchenDepartment(d.department) && !finals.some(c => c.key === d.key)).map(d => ({
    ...d, status: 'Draft', rows: departmentCountRows(state,d.department,d.date).map(r => {
      const actual = d.entries[r.itemId]?.actual ?? null;
      return { ...r, actual, difference: actual == null || actual === '' ? null : round(Number(actual) - r.remaining),
        remarks: d.entries[r.itemId]?.remarks || '' };
    })
  }));
  return [...finals,...drafts];
}
function CountDetails({ record:r, onClose }) {
  const columns = [{ key: 'name', label: 'Item' },{ key: 'unit', label: 'Unit' },
    ...[['opening','Opening'],['received','Received'],['used','Used'],['wasted','Wasted'],['returned','Returned'],
      ['remaining','Remaining'],['actual','Physical']].map(([key,label]) => ({ key,label,render:x => x[key] == null ? '—' : number(x[key]) })),
    { key: 'difference', label: 'Difference', render: x => <Difference value={x.difference}/> },{ key: 'remarks', label: 'Remarks' }];
  return <Modal title="Department count details" subtitle={r.department + ' · ' + formatDate(r.date)} wide onClose={onClose}>
    <div className="modal-body space-y-4"><div className="detail-grid">
      <div><span>Status</span><Badge>{r.status}</Badge></div><div><span>Counted by</span><strong>{r.countedBy}</strong></div>
      <div><span>Finalized by</span><strong>{r.finalizedBy || '—'}</strong></div>
      <div><span>Finalized at</span><strong>{r.finalizedAt ? formatDate(r.finalizedAt) + ' · ' + timeIST(r.finalizedAt) : '—'}</strong></div>
    </div><DataTable columns={columns} rows={r.rows} rowKey={x => x.itemId}/></div>

  </Modal>;
}
function DepartmentHistory() {
  const { state } = useInventory();
  const [department,setDepartment] = useState('All departments');
  const [category,setCategory] = useState('All categories');
  const [admin,setAdmin] = useState('All admins');
  const [status,setStatus] = useState('All statuses');
  const [from,setFrom] = useState('');
  const [to,setTo] = useState('');
  const [search,setSearch] = useState('');
  const [selected,setSelected] = useState(null);
  const records = useMemo(() => recordsFor(state),[state]);
  const rows = records.filter(r => (department === 'All departments' || r.department === department) &&
    (status === 'All statuses' || r.status === status) && (!from || r.date >= from) && (!to || r.date <= to) &&
    (admin === 'All admins' || r.countedBy === admin || r.finalizedBy === admin))
    .flatMap(r => r.rows.filter(x => (category === 'All categories' || x.category === category) &&
      [x.name,r.department,r.countedBy,r.finalizedBy].join(' ').toLowerCase().includes(search.toLowerCase()))
      .map(x => ({ ...x, id: r.key + ':' + x.itemId, record: r, date: r.date, department: r.department,
        status: r.status, countedBy: r.countedBy, finalizedBy: r.finalizedBy })))
    .sort((a,b) => b.date.localeCompare(a.date) || a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
  const paged = usePaged(rows,12);
  const columns = [{ key: 'date', label: 'Date', render: r => formatDate(r.date) },{ key: 'department', label: 'Department' },
    { key: 'name', label: 'Item', render: r => <div className="cell-stack"><strong>{r.name}</strong><small>{r.category} · {r.unit}</small></div> },
    ...[['opening','Opening'],['received','Received'],['used','Used'],['wasted','Wasted'],['returned','Returned'],
      ['actual','Closing']].map(([key,label]) => ({ key,label,render:r => r[key] == null ? '—' : number(r[key]) })),
    { key: 'difference', label: 'Difference', render: r => <Difference value={r.difference}/> },{ key: 'countedBy', label: 'Counted by' },
    { key: 'finalizedBy', label: 'Finalized by', render:r => r.finalizedBy || '—' },
    { key: 'status', label: 'Status', render: r => <Badge>{r.status}</Badge> },
    { key: 'view', label: '', render: r => <IconButton label="View count details" onClick={() => setSelected(r.record)}><Eye size={16}/></IconButton> }];
  function download() {
    exportCsv('department-daily-history',['Date','Department','Category','Item','Unit','Opening','Received','Used','Wasted','Returned',
      'Remaining','Physical','Difference','Counted by','Finalized by','Finalized at','Status'],rows.map(r =>
      [formatDate(r.date),r.department,r.category,r.name,r.unit,r.opening,r.received,r.used,r.wasted,r.returned,r.remaining,
        r.actual,r.difference,r.countedBy,r.finalizedBy,r.record.finalizedAt ? formatDate(r.record.finalizedAt) + ' ' + timeIST(r.record.finalizedAt) : '',r.status]));
  }
  return <><section className="panel table-panel"><div className="panel-heading"><div><h2>Earlier department counts</h2>
    <p>Read-only records from the earlier department stock system</p></div><Button variant="accent" onClick={download}><Download size={16}/> Export CSV</Button></div>
    <div className="table-toolbar">
      <SearchBox value={search} onChange={setSearch} placeholder="Search items or admins..."/>
      <Select aria-label="Department" value={department} onChange={e => setDepartment(e.target.value)}>
        {['All departments',...KITCHEN_DEPARTMENTS].map(d => <option key={d} value={d}>{d}</option>)}</Select>
      <Select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
        {['All categories','Cold Items','Kirana Items'].map(c => <option key={c}>{c}</option>)}</Select>
      <Select aria-label="Admin" value={admin} onChange={e => setAdmin(e.target.value)}>
        {['All admins',...new Set(records.map(r => r.countedBy).filter(Boolean))].map(a => <option key={a}>{a}</option>)}</Select>
      <Select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}>
        {['All statuses','Finalized','Draft'].map(s => <option key={s}>{s}</option>)}</Select>
      <DateInput className="date-filter" aria-label="From date" value={from} onChange={setFrom}/>
      <DateInput className="date-filter" aria-label="To date" min={from} value={to} onChange={setTo}/>
    </div><ResponsiveDataTable columns={columns} rows={paged.rows} titleKey="name" actionKeys={['view']}/><Pagination {...paged} total={rows.length}/>
  </section>{selected && <CountDetails record={selected} onClose={() => setSelected(null)}/>}</>;
}
export default function DailyHistory() {
  const { state } = useInventory();
  const hasEarlier = state.departmentCounts.some(c => isKitchenDepartment(c.department)) ||
    Object.values(state.departmentDrafts).some(d => isKitchenDepartment(d.department));
  const [earlier,setEarlier] = useState(false);
  return <><PageHeading title="Daily stock history" subtitle="Review kitchen counts and saved drafts."/>
    {hasEarlier && <div className="tabs page-tabs">
      <button className={!earlier ? 'selected' : ''} onClick={() => setEarlier(false)}>Central inventory</button>
      <button className={earlier ? 'selected' : ''} onClick={() => setEarlier(true)}>Earlier department counts</button>
    </div>}
    {earlier && hasEarlier ? <DepartmentHistory/> : <CentralDailyHistory/>}</>;
}
