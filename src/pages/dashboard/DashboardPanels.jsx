import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, ClipboardCheck, Clock, CookingPot, Layers, Plus, Trash2, Pencil, TriangleAlert, Utensils, Zap } from 'lucide-react';
import { KITCHEN_DEPARTMENTS, quantitiesByUnit, usageEntryTimeLabel, displayKitchenHistory } from '../../services/departmentLedger.js';
import { stockStatus } from '../../services/ledger.js';
import { formatDate, monthLabel, quantityLabel, timestampDate, timeIST } from '../../utils/dates.js';
import { Button, Field, Modal, Select } from '../../components/common/UI.jsx';
import DepartmentUsageForm from '../../components/departments/DepartmentUsageForm.jsx';
import StockEntryModal from '../../components/inventory/StockEntryModal.jsx';

const departmentIcons = [Utensils, CookingPot, Layers, Zap, CookingPot];
const inventoryLinks = [['Banquet inventory','/banquet/inventory'],['Cold Items','/kitchen/cold-items'],['Kirana Items','/kitchen/kirana-items']];

export function QuickActions() {
  const [action,setAction] = useState('');
  const [category,setCategory] = useState('');
  return <section className="dash-quick panel">
    <div className="dash-panel-title"><span className="dash-title-icon"><Zap size={21}/></span><div><h2>Quick Actions</h2><p>Frequently used operations</p></div></div>
    <div className="dash-quick-buttons">
      <Button onClick={() => { setCategory(''); setAction('category'); }}><Plus size={18}/> Add Stock</Button>
      <Button onClick={() => setAction('usage')}><Utensils size={18}/> Record Usage</Button>
      <Button onClick={() => setAction('wastage')}><Trash2 size={18}/> Record Wastage</Button>
      <Link className="btn btn-primary" to="/kitchen/daily-count"><ClipboardCheck size={18}/> Stock Count</Link>
    </div>
    {action === 'category' && <Modal title="Add stock" subtitle="Choose an inventory category." onClose={() => setAction('')}>
      <div className="modal-body"><Field label="Category" required><Select value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">Select a category</option>{['Banquet','Cold Items','Kirana Items'].map(c => <option key={c}>{c}</option>)}</Select></Field></div>
      <div className="modal-actions"><Button variant="secondary" onClick={() => setAction('')}>Cancel</Button>
        <Button disabled={!category} onClick={() => setAction('purchase')}>Continue</Button></div>
    </Modal>}
    {action === 'purchase' && <StockEntryModal category={category} kind="purchase" onClose={() => setAction('')}/>}
    {(action === 'usage' || action === 'wastage') && <Modal title={action === 'wastage' ? 'Record wastage' : 'Record stock usage'}
      subtitle="Record a movement from central kitchen stock." wide onClose={() => setAction('')}>
      <DepartmentUsageForm intent={action} onCancel={() => setAction('')} onComplete={() => setAction('')}/>
    </Modal>}
  </section>;
}
function UnitValues({ rows, field }) {
  const entries = Object.entries(quantitiesByUnit(rows,field)).filter(([,v]) => v > 0);
  return entries.length ? <span className="dash-unit-values">{entries.map(([unit,value]) =>
    <span key={unit}>{quantityLabel(value,unit)}</span>)}</span> : '—';
}
export function DepartmentUsagePanel({ usage }) {
  return <section className="panel dash-panel dash-department-panel">
    <div className="dash-panel-heading"><div className="dash-panel-title"><span className="dash-title-icon"><CookingPot size={22}/></span>
      <div><h2>Today's Kitchen Usage</h2><p>Department-wise</p></div></div>
      <Link className="dash-view-link" to="/kitchen/department-consumption">View all <ArrowRight size={15}/></Link></div>
    <div className="dash-table-scroll"><table className="dash-table"><thead><tr>
      {['Department','Items used','Quantity used','Wastage','Last usage','Recorded by'].map(c => <th key={c}>{c}</th>)}
    </tr></thead><tbody>{KITCHEN_DEPARTMENTS.map((department,index) => {
      const rows = usage.filter(r => r.department === department), last = rows[0], Icon = departmentIcons[index];
      const count = new Set(rows.filter(r => r.usedQuantity > 0).map(r => r.itemId)).size;
      return <tr key={department}><td><Link className="dash-dept-link" to={'/kitchen/department-consumption?department=' + encodeURIComponent(department)}>
        <Icon size={18}/> {department}</Link></td><td>{count}</td>
        <td><UnitValues rows={rows} field="usedQuantity"/></td><td><UnitValues rows={rows} field="wastedQuantity"/></td>
        <td>{last ? usageEntryTimeLabel(last) : '—'}</td><td>{last?.adminName || '—'}</td></tr>;
    })}</tbody></table></div>
  </section>;
}
export function LowStockPanel({ alerts }) {
  const [open,setOpen] = useState(false);
  return <section className="panel dash-panel" id="stock-alerts">
    <div className="dash-panel-heading"><div className="dash-panel-title"><span className="dash-title-icon warning"><TriangleAlert size={21}/></span>
      <div><h2>Low Stock Alerts</h2><p>At or below the alert level</p></div></div>
      <button className="dash-view-link" onClick={() => setOpen(true)}>View all <ArrowRight size={15}/></button></div>
    <div className="dash-table-scroll"><table className="dash-table"><thead><tr><th>Item name</th><th>Current stock</th><th>Minimum stock</th></tr></thead>
      <tbody>{alerts.map(i => <tr key={i.id}><td><Link className="dash-item-link" to={inventoryLinks.find(([c]) => c === (i.category === 'Banquet' ? 'Banquet inventory' : i.category))?.[1] || '/banquet/inventory'}>{i.name}</Link></td>
        <td><span className="dash-low-badge">{quantityLabel(i.available,i.unit)}</span></td><td>{quantityLabel(i.minStock,i.unit)}</td></tr>)}
        {!alerts.length && <tr><td colSpan={3}>No low-stock items.</td></tr>}</tbody></table></div>
    {open && <Modal title="View inventory" subtitle="Choose a category to review its stock." onClose={() => setOpen(false)}>
      <div className="modal-body space-y-2">{inventoryLinks.map(([label,to]) => <Link className="dash-inventory-link" key={to} to={to} onClick={() => setOpen(false)}>{label}<ArrowRight size={16}/></Link>)}</div>
    </Modal>}
  </section>;
}
function logQuantity(log, items) {
  const parse = v => { try { return JSON.parse(v); } catch { return null; } };
  const before = parse(log.previous), after = parse(log.updated);
  const value = v => typeof v === 'number' ? v : v?.available;
  const a = value(before), b = value(after);
  if (typeof a !== 'number' || typeof b !== 'number' || a === b) return '';
  const item = items.find(i => i.name === log.itemName && i.category === log.category);
  return item ? quantityLabel(Math.abs(b-a),item.unit) : '';
}
export function RecentActivityPanel({ state, today }) {
  const logs = [...state.logs].sort((a,b) => Date.parse(b.at) - Date.parse(a.at) || (b.order || 0) - (a.order || 0))
    .slice(0,5).map(displayKitchenHistory);
  return <section className="panel dash-panel">
    <div className="dash-panel-heading"><div className="dash-panel-title"><span className="dash-title-icon"><Clock size={21}/></span>
      <div><h2>Recent Activity</h2><p>Latest inventory changes</p></div></div>
      <Link className="dash-view-link" to="/activity-logs">View all <ArrowRight size={15}/></Link></div>
    <div className="dash-activity-list">{logs.map(log => {
      const tone = log.action === 'Deleted' ? 'danger' : ['Added','Stock IN'].includes(log.action) ? 'success' : 'update';
      const Icon = tone === 'danger' ? Trash2 : tone === 'success' ? Plus : Pencil;
      const q = logQuantity(log,state.items);
      return <div className="dash-activity-row" key={log.id}><span className={'dash-activity-icon ' + tone}><Icon size={17}/></span>
        <div><strong>{log.action}{q ? ' · ' + q : ''}</strong><p>{log.itemName || 'Stock count'} · {log.adminName}</p></div>
        <time dateTime={log.at}>{timestampDate(log.at) === today ? 'Today' : formatDate(log.at)}, {timeIST(log.at)}</time></div>;
    })}{!logs.length && <p className="dash-empty">No activity recorded yet.</p>}</div>
  </section>;
}
export function StockHealthPanel({ items, counts, today }) {
  const statuses = ['In stock','Low stock','Out of stock'];
  const totals = statuses.map(s => items.filter(i => stockStatus(i.available,i.minStock) === s).length);
  const percent = n => items.length ? Math.round(n / items.length * 100) : 0;
  const ok = items.length ? totals[0] / items.length * 100 : 0;
  const lowEnd = items.length ? (totals[0] + totals[1]) / items.length * 100 : 0;
  const daily = ['Cold Items','Kirana Items'].every(category => counts.some(c => c.kind === 'daily' && c.period === today && c.category === category));
  const monthly = counts.some(c => c.kind === 'monthly' && c.period === today.slice(0,7) && c.category === 'Banquet');
  return <section className="panel dash-panel dash-health">
    <div className="dash-panel-title"><span className="dash-title-icon"><Layers size={21}/></span><div><h2>Stock Health</h2><p>Current active inventory</p></div></div>
    <div className="dash-health-content">
      <div className="dash-donut" role="img" aria-label={`Stock OK ${percent(totals[0])} percent`}
        style={{ background: `conic-gradient(#16803d 0% ${ok}%, #e5a008 ${ok}% ${lowEnd}%, #dc2626 ${lowEnd}% 100%)` }}>
        <div><strong>{percent(totals[0])}%</strong><span>Stock OK</span></div>
      </div>
      <div className="dash-health-legend">{['Stock OK','Low stock','Out of stock'].map((s,i) => <div key={s}>
        <span className={'dash-legend-dot dot-' + i}/><span>{s}</span><strong>{totals[i]}</strong></div>)}</div>
      <div className="dash-count-summary"><div className="dash-count-heading"><CalendarDays size={19}/><h3>Next Stock Count</h3></div>
        <Link to="/kitchen/daily-count"><strong>Kitchen · Daily</strong><span>{daily ? 'Today finalized' : 'Today not finalized'}</span></Link>
        <Link to="/banquet/monthly-count"><strong>Banquet · Monthly</strong><span>{monthly ? monthLabel(today.slice(0,7)) + ' finalized' : monthLabel(today.slice(0,7)) + ' not finalized'}</span></Link>
      </div>
    </div>
  </section>;
}
