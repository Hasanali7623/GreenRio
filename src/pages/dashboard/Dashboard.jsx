import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Armchair, Snowflake, Wheat, Utensils, TriangleAlert, CalendarDays, UserRound, PackageMinus, ArrowUpRight, Leaf, Layers, Clock } from 'lucide-react';
import { useInventory } from '../../context/InventoryContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getBalance, isLowStock } from '../../services/ledger.js';
import { departmentUsageRows, quantitiesByUnit } from '../../services/departmentLedger.js';
import { todayIST, dateLabel, timeIST, quantityLabel } from '../../utils/dates.js';
import { QuickActions, DepartmentUsagePanel, LowStockPanel, RecentActivityPanel, StockHealthPanel } from './DashboardPanels.jsx';
import DepartmentUsageTable from '../../components/departments/DepartmentUsageTable.jsx';
import './dashboard.css';

const inventoryCards = [
  ['Banquet inventory', 'Banquet', Armchair, '/banquet/inventory'],
  ['Cold items', 'Cold Items', Snowflake, '/kitchen/cold-items'],
  ['Kirana items', 'Kirana Items', Wheat, '/kitchen/kirana-items']
];
function Welcome({ now, admin }) {
  return <section className="dashboard-welcome">
    <svg className="welcome-ornament" viewBox="0 0 340 190" fill="none" aria-hidden="true">
      {[0, 9, 18, 27].map(n => <path key={n}
        d={`M${79+n} 184V${83+n*.45}Q${79+n} ${43+n} 170 ${12+n*1.5}Q${261-n} ${43+n} ${261-n} ${83+n*.45}V184`}/>)}
      {[22, 252].map(x => <g key={x}>
        <path d={`M${x} 184v-65q0-22 22-36q22 14 22 36v65`}/>
        <path d={`M${x+6} 184v-63q0-17 16-28q16 11 16 28v63`}/>
      </g>)}
      <path d="M0 173h340M0 181h340M0 188h340M170 50v123M121 173V94q0-22 49-43q49 21 49 43v79"/>
    </svg>
    <div className="welcome-copy">
      <div className="welcome-eyebrow"><span/> Green Rio workspace</div>
      <h1>Welcome to <span>Green Rio</span> <Leaf className="welcome-leaf" aria-hidden="true"/></h1>
      <p>Restaurant &amp; Banquet Stock Management</p>
    </div>
    <div className="welcome-meta">
      <span><CalendarDays size={16}/> {dateLabel(todayIST(now), { day: 'numeric', month: 'short', year: 'numeric', weekday: 'short' })}</span>
      <span><Clock size={16}/> {timeIST(now)}</span>
      <span><UserRound size={16}/> {admin.name}</span>
    </div>
  </section>;
}
function Metric({ label, value, icon: Icon, to, href, caption, tone = 'emerald' }) {
  const content = <>
    <div className="metric-top"><span className={'metric-icon metric-' + tone}><Icon size={21}/></span>
      {(to || href) && <ArrowUpRight className="metric-arrow" size={16}/>}</div>
    <div className="metric-value">{value}</div>
    <div className="metric-label">{label}</div>
    <div className="metric-caption">{caption}</div>
  </>;
  const className = 'metric-card metric-tone-' + tone;
  if (to) return <Link className={className} to={to}>{content}</Link>;
  if (href) return <a className={className} href={href}>{content}</a>;
  return <div className={className}>{content}</div>;
}
function UnitMetric({ totals }) {
  const entries = Object.entries(totals).filter(([,value]) => value > 0);
  return <span className="metric-units">{entries.length ? entries.map(([unit,value]) =>
    <span key={unit}>{quantityLabel(value,unit)}</span>) : '0'}</span>;
}
export default function Dashboard() {
  const { state } = useInventory();
  const { admin } = useAuth();
  const [now,setNow] = useState(() => new Date());
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 30000); return () => window.clearInterval(timer); }, []);
  const today = todayIST(now);
  const items = state.items.filter(i => !i.deletedAt).map(i => ({ ...i, ...getBalance(state.transactions,i.id) }));
  const usage = departmentUsageRows(state).filter(r => r.date === today);
  const used = quantitiesByUnit(usage,'usedQuantity');
  const wasted = quantitiesByUnit(usage,'wastedQuantity');
  const alerts = items.filter(i => isLowStock(i.available,i.minStock))
    .sort((a,b) => a.available - b.available || a.name.localeCompare(b.name));
  return <div className="dashboard-page">
    <Welcome now={now} admin={admin}/>
    <div className="dashboard-section-heading"><span className="dashboard-section-icon"><Layers size={21}/></span>
      <div><h2>Stock Summary</h2><p>Current inventory and today's activity</p></div></div>
    <div className="simple-dashboard-grid">
      {inventoryCards.map(([label,category,icon,to], index) =>
        <Metric key={category} label={label} value={items.filter(i => i.category === category).length}
          icon={icon} to={to} caption="Active inventory items" tone={['purple','blue','gold'][index]}/>)}
      <Metric label="Today's usage" value={<UnitMetric totals={used}/>} icon={Utensils} caption="By measurement unit" tone="green"/>
      <Metric label="Today's wastage" value={<UnitMetric totals={wasted}/>} icon={TriangleAlert} caption="By measurement unit" tone="orange"/>
      <Metric label="Low stock" value={alerts.length} icon={PackageMinus} href="#stock-alerts" caption="At or below alert level" tone="red"/>
    </div>
    <QuickActions/>
    <div className="dash-panel-grid">
      <DepartmentUsagePanel usage={usage}/>
      <LowStockPanel alerts={alerts}/>
      <StockHealthPanel items={items} counts={state.counts} today={today}/>
      <RecentActivityPanel state={state} today={today}/>
    </div>
    <div className="dashboard-usage-table"><DepartmentUsageTable dashboard/></div>
  </div>;
}
