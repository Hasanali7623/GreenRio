import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Download, Eye, Pencil, Trash2 } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext.jsx';
import { departmentUsageRows, usageEntryTimeLabel, KITCHEN_DEPARTMENTS, KITCHEN_CATEGORIES,
  kitchenDepartmentFilterOptions, kitchenDepartmentLabel } from '../../services/departmentLedger.js';
import { todayIST, formatDate, timeIST, usageTimeLabel, quantityLabel } from '../../utils/dates.js';
import { exportCsv } from '../../utils/export.js';
import { Badge, Button, ErrorMessage, Field, IconButton, Modal, Pagination, ResponsiveDataTable, SearchBox, Select, usePaged } from '../common/UI.jsx';
import DateInput from '../forms/DateInput.jsx';
import DepartmentUsageForm from './DepartmentUsageForm.jsx';

function UsageDetails({ row, onClose }) {
  const fields = [['Usage date',formatDate(row.date)],['Actual usage time',usageTimeLabel(row.usageTime)],['Department',row.department],
    ['Category',row.category],['Item',row.name],['Used',quantityLabel(row.usedQuantity,row.unit)],
    ['Wasted',quantityLabel(row.wastedQuantity,row.unit)],['Wastage reason',row.reason || '—'],['Recorded by',row.adminName],
    ['Record created',formatDate(row.createdAt) + ' · ' + timeIST(row.createdAt)],['Remarks',row.remarks || '—']];
  return <Modal title="Stock usage details" onClose={onClose}><div className="modal-body detail-grid">
    {fields.map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
  </div></Modal>;
}
function DeleteUsage({ row, onClose }) {
  const { run } = useInventory();
  const [reason,setReason] = useState(''), [error,setError] = useState('');
  function submit(e) {
    e.preventDefault();
    try { run('deleteDepartmentUsage',[row.id,reason],'Usage entry deleted.'); onClose(); }
    catch (err) { setError(err.message); }
  }
  return <Modal title="Delete usage entry?" subtitle="The original record remains in the activity history." onClose={onClose}>
    <form onSubmit={submit}><div className="modal-body space-y-4"><p>{row.name} · {row.department} · {formatDate(row.date)}</p>
      <Field label="Deletion reason" required><textarea className="control" required minLength={3} maxLength={500}
        value={reason} onChange={e => setReason(e.target.value)}/></Field><ErrorMessage>{error}</ErrorMessage></div>
      <div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="danger">Delete entry</Button></div></form></Modal>;
}
export default function DepartmentUsageTable({ dashboard = false, initialDepartment = '' }) {
  const { state } = useInventory();
  const [department,setDepartment] = useState(kitchenDepartmentFilterOptions(state).includes(initialDepartment) ? initialDepartment : 'All departments');
  const [category,setCategory] = useState('All categories');
  const [date,setDate] = useState(dashboard ? todayIST() : '');
  const [to,setTo] = useState('');
  const [search,setSearch] = useState('');
  const [selected,setSelected] = useState(null), [editing,setEditing] = useState(null), [deleting,setDeleting] = useState(null);
  const all = useMemo(() => departmentUsageRows(state),[state]);
  const rows = all.filter(r => (department === 'All departments' || r.department === department) &&
    (category === 'All categories' || r.category === category) && (!date || (dashboard ? r.date === date : r.date >= date)) &&
    (!to || r.date <= to) && [r.name,r.department,r.adminName,r.reason].join(' ').toLowerCase().includes(search.toLowerCase()));
  const paged = usePaged(rows,dashboard ? 6 : 12);
  const editable = r => r.source === 'central' && KITCHEN_DEPARTMENTS.includes(r.department) &&
    !state.counts.some(c => c.category === r.category && (c.cutoff || c.period) >= r.date);
  const columns = [
    { key: 'time', label: 'Usage time', render: r => <div className="cell-stack"><strong>{usageEntryTimeLabel(r)}</strong><small>{formatDate(r.date)}</small></div> },
    { key: 'department', label: 'Department' },{ key: 'category', label: 'Category' },
    { key: 'name', label: 'Item' },{ key: 'used', label: 'Used', render: r => quantityLabel(r.usedQuantity,r.unit) },
    { key: 'wasted', label: 'Wasted', render: r => quantityLabel(r.wastedQuantity,r.unit) },{ key: 'adminName', label: 'Recorded by' },
    ...(!dashboard ? [{ key: 'actions', label: 'Actions', render: r => <div className="row-actions">
      <IconButton label="View usage details" onClick={() => setSelected(r)}><Eye size={16}/></IconButton>
      <IconButton label="Edit usage" disabled={!editable(r) || !!r.item.deletedAt} onClick={() => setEditing(r)}><Pencil size={16}/></IconButton>
      <IconButton label="Delete usage" disabled={!editable(r) || !!r.item.deletedAt} onClick={() => setDeleting(r)}><Trash2 size={16}/></IconButton>
    </div> }] : [])
  ];
  function download() {
    exportCsv('department-usage',['Usage date','Usage time (IST)','Department','Category','Item','Used','Wasted','Unit',
      'Wastage reason','Recorded by','Created at','Remarks'], rows.map(r => [formatDate(r.date),usageEntryTimeLabel(r),r.department,
      r.category,r.name,r.usedQuantity,r.wastedQuantity,r.unit,r.reason,r.adminName,
      formatDate(r.createdAt) + ' ' + timeIST(r.createdAt),r.remarks]));
  }
  return <section className="panel table-panel usage-table-panel">
    <div className="panel-heading"><div><h2>{dashboard ? 'Recent Kitchen Usage' : 'Daily consumption history'}</h2>
      <p>{dashboard ? 'Latest recorded usage and wastage, by actual usage time' : 'Individual usage entries and their creation details'}</p></div>
      {dashboard ? <Link className="text-link" to="/kitchen/department-consumption">View all <ArrowRight size={15}/></Link> :
        <Button variant="accent" onClick={download}><Download size={16}/> Export CSV</Button>}</div>
    {!dashboard && <div className="table-toolbar">
      {!dashboard && <SearchBox value={search} onChange={setSearch} placeholder="Search items or admins..."/>}
      <Select aria-label="Filter department" value={department} onChange={e => setDepartment(e.target.value)}>
        {['All departments',...kitchenDepartmentFilterOptions(state)].map(d => <option key={d} value={d}>{kitchenDepartmentLabel(d)}</option>)}</Select>
      <Select aria-label="Filter category" value={category} onChange={e => setCategory(e.target.value)}>
        {['All categories',...KITCHEN_CATEGORIES].map(c => <option key={c}>{c}</option>)}</Select>
      <DateInput className="date-filter" aria-label={dashboard ? 'Usage date' : 'From date'} max={todayIST()} value={date} onChange={setDate}/>
      {!dashboard && <DateInput className="date-filter" aria-label="To date" min={date} max={todayIST()} value={to} onChange={setTo}/>}
      {dashboard && !date && <Badge tone="blue">All dates</Badge>}
    </div>}
    <ResponsiveDataTable columns={columns} rows={paged.rows} titleKey="name" actionKeys={['actions']} emptyText="No usage entries match these filters."/>
    {!dashboard && <Pagination {...paged} total={rows.length}/>}
    {selected && <UsageDetails row={selected} onClose={() => setSelected(null)}/>}
    {editing && <Modal title="Correct usage entry" subtitle="The original entry stays in the audit history." onClose={() => setEditing(null)}>
      <DepartmentUsageForm initial={editing} onCancel={() => setEditing(null)} onComplete={() => setEditing(null)}/></Modal>}
    {deleting && <DeleteUsage row={deleting} onClose={() => setDeleting(null)}/>}
  </section>;
}
