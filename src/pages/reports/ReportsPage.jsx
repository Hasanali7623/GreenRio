import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import DateInput from '../../components/forms/DateInput.jsx';
import { Brand } from '../../components/layout/Brand.jsx';
import { useInventory } from '../../context/InventoryContext.jsx';
import { REPORTS, reportRows, reportColumns, reportCell } from '../../services/reports.js';
import { KITCHEN_CATEGORIES, kitchenDepartmentFilterOptions, kitchenDepartmentLabel } from '../../services/departmentLedger.js';
import { todayIST, isDate } from '../../utils/dates.js';
import { exportCsv } from '../../utils/export.js';
import { Badge, Button, Field, PageHeading, Pagination, ResponsiveDataTable, SearchBox, Select, usePaged } from '../../components/common/UI.jsx';

export default function ReportsPage() {
  const { state } = useInventory();
  const [params,setParams] = useSearchParams();
  const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'');
  const def = REPORTS.find(r => slug(r.name) === params.get('type')) || REPORTS[0];
  const [date,setDate] = useState(todayIST()), [month,setMonth] = useState(todayIST().slice(0,7));
  const [department,setDepartment] = useState('All departments'), [category,setCategory] = useState('All categories');
  const [search,setSearch] = useState('');
  const filters = { date, month, ...(def.departmentReport ? { kitchenDepartment: department, category } : {}) };
  const rows = reportRows(state,def,filters).filter(r => [r.item,r.department,r.category,r.admin].join(' ').toLowerCase().includes(search.toLowerCase()));
  const specs = reportColumns(def), paged = usePaged(rows,12);
  const columns = specs.map(([key,label]) => ({ key,label,render:r => key === 'status' ? <Badge>{reportCell(r,key)}</Badge> : reportCell(r,key) }));
  function download() { exportCsv(slug(def.name),specs.map(s => s[1]),rows.map(r => specs.map(([key]) => reportCell(r,key)))); }
  return <>
    <div className="report-masthead">
      <Brand/>
      <div className="report-masthead-divider" aria-hidden="true"/>
      <PageHeading title="Reports" subtitle="Review daily kitchen and monthly banquet records."/>
    </div>
    <section className="panel report-filters">
      <div className="form-grid report-filter-grid">
        <Field label="Report"><Select value={def.name} onChange={e => { setParams({ type: slug(e.target.value) }); setSearch(''); }}>
          {REPORTS.map(r => <option key={r.name}>{r.name}</option>)}</Select></Field>
        {def.monthly ? <Field label="Month"><input className="control" type="month" max={todayIST().slice(0,7)} value={month}
          onChange={e => { if (e.target.value) setMonth(e.target.value); }}/></Field> :
          <Field label="Date"><DateInput required max={todayIST()} value={date} onChange={v => { if (isDate(v)) setDate(v); }}/></Field>}
        {def.departmentReport && <>
          <Field label="Department"><Select value={department} onChange={e => setDepartment(e.target.value)}>
            {['All departments',...kitchenDepartmentFilterOptions(state)].map(d => <option key={d} value={d}>{kitchenDepartmentLabel(d)}</option>)}</Select></Field>
          <Field label="Category"><Select value={category} onChange={e => setCategory(e.target.value)}>
            {['All categories',...KITCHEN_CATEGORIES].map(c => <option key={c}>{c}</option>)}</Select></Field>
        </>}
      </div>
    </section>
    <section className="panel table-panel"><div className="panel-heading"><div><h2>{def.name}</h2><p>{rows.length} records</p></div>
      <Button variant="accent" onClick={download}><Download size={16}/> Export CSV</Button></div>
      <div className="table-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search report..."/></div>
      <ResponsiveDataTable columns={columns} rows={paged.rows} titleKey="item"/><Pagination {...paged} total={rows.length}/>
    </section>
  </>;
}
