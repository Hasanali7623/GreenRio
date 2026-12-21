import React, { useMemo, useState } from 'react';
import { Download, Eye } from 'lucide-react';
import { KITCHEN_DEPARTMENTS, displayKitchenHistory } from '../../services/departmentLedger.js';
import DateInput from '../../components/forms/DateInput.jsx';
import { useInventory } from '../../context/InventoryContext.jsx';
import { timestampDate, formatDate, timeIST } from '../../utils/dates.js';
import { exportCsv } from '../../utils/export.js';
import { Badge, Button, ResponsiveDataTable, IconButton, Modal, PageHeading, Pagination, SearchBox, Select, usePaged } from '../../components/common/UI.jsx';

function quantityDisplay(value) {
  if (value == null || value === '') return '—';
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed === 'number') return String(parsed);
    if (parsed && typeof parsed === 'object') {
      if (parsed.centralStock != null) return String(parsed.centralStock);
      if (parsed.departmentStock != null) return String(parsed.departmentStock);
      if (parsed.available != null) return String(parsed.available);
      if (parsed.usedQuantity != null || parsed.wastedQuantity != null)
        return 'Used ' + (parsed.usedQuantity || 0) + ' · Wasted ' + (parsed.wastedQuantity || 0);
      if (Array.isArray(parsed.events)) {
        const used = parsed.events.filter(e => e.type === 'USED').reduce((s,e) => s + Number(e.quantity || 0),0);
        const wasted = parsed.events.filter(e => e.type === 'WASTAGE').reduce((s,e) => s + Number(e.quantity || 0),0);
        if (used || wasted) return 'Used ' + used + ' · Wasted ' + wasted;
      }
      if (parsed.quantity != null) return String(parsed.quantity);
    }
  } catch { /* Older records may contain a plain value. */ }
  return /^-?\d+(\.\d+)?$/.test(String(value)) ? String(value) : '—';
}
function valueDisplay(value) {
  if (!value) return '—';
  try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; }
}
export function ActivityDetails({ log, onClose }) {
  const fields = [['Activity ID',log.id],['Date',formatDate(timestampDate(log.at))],['Time',timeIST(log.at)],
    ['Admin ID',log.adminId],['Admin name',log.adminName],['Department',log.department],['Kitchen department',log.kitchenDepartment],['Category',log.category],
    ['Item',log.itemName],['Action',log.action],['Remarks',log.remarks || '—']];
  return <Modal title="Activity details" onClose={onClose} wide><div className="modal-body space-y-5">
    <div className="detail-grid">{fields.map(([label,value]) => <div key={label}><span>{label}</span><strong>{value || '—'}</strong></div>)}</div>
    <div className="detail-values"><div><span>Previous value</span><pre>{valueDisplay(log.previous)}</pre></div>
      <div><span>Updated value</span><pre>{valueDisplay(log.updated)}</pre></div></div>
  </div></Modal>;
}
export default function ActivityLogs() {
  const { state } = useInventory();
  const logs = useMemo(() => state.logs.map(displayKitchenHistory), [state.logs]);
  const actions = [...new Set(logs.map(l => l.action).filter(Boolean))].sort();
  const [search,setSearch] = useState('');
  const [department,setDepartment] = useState('All departments');
  const [kitchenDepartment,setKitchenDepartment] = useState('All kitchen departments');
  const [category,setCategory] = useState('All categories');
  const [action,setAction] = useState('All actions');
  const [from,setFrom] = useState('');
  const [to,setTo] = useState('');
  const [selected,setSelected] = useState(null);
  const rows = useMemo(() => [...logs].sort((a,b) => Date.parse(b.at) - Date.parse(a.at) || b.order - a.order).filter(l => {
    const date = timestampDate(l.at);
    return (!from || date >= from) && (!to || date <= to) && (department === 'All departments' || l.department === department) &&
      (kitchenDepartment === 'All kitchen departments' || l.kitchenDepartment === kitchenDepartment) &&
      (category === 'All categories' || l.category === category) && (action === 'All actions' || l.action === action) &&
      [l.itemName,l.adminName,l.id].join(' ').toLowerCase().includes(search.toLowerCase());
  }), [logs,search,department,kitchenDepartment,category,action,from,to]);
  const paged = usePaged(rows, 12);
  function download() {
    exportCsv('admin-activity', ['Activity ID','Date','Time','Admin ID','Admin name','Department','Kitchen department','Category','Item','Action','Previous value','Updated value','Remarks'],
      rows.map(l => [l.id,formatDate(timestampDate(l.at)),timeIST(l.at),l.adminId,l.adminName,l.department,l.kitchenDepartment,l.category,l.itemName,l.action,l.previous,l.updated,l.remarks]));
  }
  const columns = [
    { key: 'at', label: 'Date & time', render: l => <div className="cell-stack"><strong>{formatDate(timestampDate(l.at))}</strong><small>{timeIST(l.at)}</small></div> },
    { key: 'adminName', label: 'Admin', render: l => <div className="cell-stack"><strong>{l.adminName}</strong><small>{l.adminId}</small></div> },
    { key: 'department', label: 'Department', render: l => l.kitchenDepartment || l.department }, { key: 'itemName', label: 'Item' },
    { key: 'action', label: 'Action', render: l => <Badge>{l.action}</Badge> },
    { key: 'previous', label: 'Previous qty', render: l => quantityDisplay(l.previous) },
    { key: 'updated', label: 'Updated qty', render: l => quantityDisplay(l.updated) },
    { key: 'view', label: '', render: l => <IconButton label="View activity details" onClick={() => setSelected(l)}><Eye size={17}/></IconButton> }
  ];
  return <>
    <PageHeading title="Activity logs" subtitle="Review the audit trail for all inventory changes.">
      <Button variant="accent" onClick={download}><Download size={17}/> Export CSV</Button>
    </PageHeading>
    <section className="panel table-panel">
      <div className="table-toolbar">
        <SearchBox value={search} onChange={setSearch} placeholder="Search items or admins..."/>
        <Select aria-label="Department" value={department} onChange={e => setDepartment(e.target.value)}>
          {['All departments','Banquet','Kitchen'].map(d => <option key={d}>{d}</option>)}</Select>
        <Select aria-label="Kitchen department" value={kitchenDepartment} onChange={e => setKitchenDepartment(e.target.value)}>
          {['All kitchen departments',...KITCHEN_DEPARTMENTS].map(d => <option key={d} value={d}>{d}</option>)}</Select>
        <Select aria-label="Category" value={category} onChange={e => setCategory(e.target.value)}>
          {['All categories','Banquet','Cold Items','Kirana Items'].map(c => <option key={c}>{c}</option>)}</Select>
        <Select aria-label="Action" value={action} onChange={e => setAction(e.target.value)}>
          {['All actions',...actions].map(a => <option key={a}>{a}</option>)}</Select>
        <DateInput className="date-filter" aria-label="From date" value={from} onChange={setFrom}/>
        <DateInput className="date-filter" aria-label="To date" min={from} value={to} onChange={setTo}/>
      </div>
      <ResponsiveDataTable columns={columns} rows={paged.rows} titleKey="itemName" actionKeys={['view']}/><Pagination {...paged} total={rows.length}/>
    </section>
    {selected && <ActivityDetails log={selected} onClose={() => setSelected(null)}/>}
  </>;
}
