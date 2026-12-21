import React from 'react';
import { Link } from 'react-router-dom';
import { Armchair, Snowflake, Wheat, Utensils, TriangleAlert, CalendarDays, UserRound, PackageMinus, ArrowUpRight } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getBalance, isLowStock, stockStatus } from '../../services/ledger.js';
import { departmentUsageRows, quantitiesByUnit } from '../../services/departmentLedger.js';
import { todayIST, formatDate, quantityLabel } from '../../utils/dates.js';
import { Badge, EmptyState } from '../../components/common/UI.jsx';
import DepartmentUsageCards from '../../components/departments/DepartmentUsageCards.jsx';
import DepartmentUsageTable from '../../components/departments/DepartmentUsageTable.jsx';

const inventoryCards = [
  ['Banquet inventory', 'Banquet', Armchair, '/banquet/inventory'],
  ['Cold items', 'Cold Items', Snowflake, '/kitchen/cold-items'],
  ['Kirana items', 'Kirana Items', Wheat, '/kitchen/kirana-items']
];
function Welcome({ date, admin }) {
  return <section className="dashboard-welcome">
    <svg className="welcome-ornament" viewBox="0 0 390 210" fill="none" aria-hidden="true">
      {[0, 13, 26, 39, 52].map(n => <path key={n}
        d={`M${45+n} 210V${112+n*.38}a${150-n} ${150-n} 0 0 1 ${300-2*n} 0V210`}/>)}
      <path d="M0 191h390M0 202h390"/>
    </svg>
    <div className="welcome-copy">
      <div className="welcome-eyebrow"><span/> Green Rio workspace</div>
      <h1>Welcome to Green Rio</h1>
      <p>Banquet &amp; Kitchen Stock Management</p>
    </div>
    <div className="welcome-meta">
      <span><CalendarDays size={16}/> {formatDate(date)}</span>
      <span><UserRound size={16}/> {admin.name}</span>
    </div>
  </section>;
}
function Metric({ label, value, icon: Icon, to, href, caption, tone = 'green' }) {
  const content = <>
    <div className="metric-top"><span className={'metric-icon metric-' + tone}><Icon size={21}/></span>
      {(to || href) && <ArrowUpRight className="metric-arrow" size={16}/>}</div>
    <div className="metric-value">{value}</div>
    <div className="metric-label">{label}</div>
    <div className="metric-caption">{caption}</div>
  </>;
  if (to) return <Link className="metric-card" to={to}>{content}</Link>;
  if (href) return <a className="metric-card" href={href}>{content}</a>;
  return <div className="metric-card">{content}</div>;
}
function UnitMetric({ totals }) {
  const entries = Object.entries(totals).filter(([,value]) => value > 0);
  return <span className="metric-units">{entries.length ? entries.map(([unit,value]) =>
    <span key={unit}>{quantityLabel(value,unit)}</span>) : '0'}</span>;
}
export default function Dashboard() {
  const { state } = useInventory();
  const { admin } = useAuth();
  const today = todayIST();
  const items = state.items.filter(i => !i.deletedAt).map(i => ({ ...i, ...getBalance(state.transactions,i.id) }));
  const usage = departmentUsageRows(state).filter(r => r.date === today);
  const used = quantitiesByUnit(usage,'usedQuantity');
  const wasted = quantitiesByUnit(usage,'wastedQuantity');
  const alerts = items.filter(i => isLowStock(i.available,i.minStock))
    .sort((a,b) => a.available - b.available || a.name.localeCompare(b.name));
  return <>
    <Welcome date={today} admin={admin}/>
    <div className="section-title summary-title"><div><h2>Stock summary</h2><p>Current inventory and today's activity</p></div></div>
    <div className="simple-dashboard-grid">
      {inventoryCards.map(([label,category,icon,to], index) =>
        <Metric key={category} label={label} value={items.filter(i => i.category === category).length}
          icon={icon} to={to} caption="Active inventory items" tone={index === 1 ? 'sage' : index === 2 ? 'wood' : 'green'}/>)}
      <Metric label="Today's usage" value={<UnitMetric totals={used}/>} icon={Utensils} caption="By measurement unit" tone="sage"/>
      <Metric label="Today's wastage" value={<UnitMetric totals={wasted}/>} icon={TriangleAlert} caption="By measurement unit" tone="wood"/>
      <Metric label="Low stock" value={alerts.length} icon={PackageMinus} href="#stock-alerts" caption="At or below alert level" tone="gold"/>
    </div>
    <DepartmentUsageCards state={state}/>
    <DepartmentUsageTable dashboard/>
    <section className="panel alerts-panel" id="stock-alerts">
      <div className="panel-heading"><div><h2>Low-stock alerts</h2><p>Items at or below their configured alert level</p></div>
        <span className="alert-heading-icon"><TriangleAlert size={19}/></span></div>
      <div className="alert-list">
        {alerts.map(i => <Link key={i.id} to={i.category === 'Banquet' ? '/banquet/inventory' :
          i.category === 'Cold Items' ? '/kitchen/cold-items' : '/kitchen/kirana-items'} className="alert-row">
          <span><strong>{i.name}</strong><small>{i.category} · {quantityLabel(i.available,i.unit)} available</small></span>
          <Badge>{stockStatus(i.available,i.minStock)}</Badge>
        </Link>)}
        {!alerts.length && <EmptyState title="All clear" text="No items are low on stock."/>}
      </div>
    </section>
  </>;
}
