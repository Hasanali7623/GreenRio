import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Utensils, Coffee, CookingPot, Flame, Wheat } from 'lucide-react';
import { KITCHEN_DEPARTMENTS, departmentUsageRows, usageEntryTimeLabel } from '../../services/departmentLedger.js';
import { todayIST, quantityLabel, round } from '../../utils/dates.js';

const icons = [Utensils, Coffee, CookingPot, Flame, Wheat];
export default function DepartmentUsageCards({ state }) {
  const entries = departmentUsageRows(state).filter(r => r.date === todayIST());
  return <>
    <div className="dashboard-section-heading"><span className="dashboard-section-icon"><Utensils size={21}/></span><div><h2>Today's Kitchen Department Usage</h2>
      <p>Daily usage by department</p></div><span className="dashboard-heading-rule" aria-hidden="true"/></div>
    <div className="simple-department-grid">{KITCHEN_DEPARTMENTS.map((department,index) => {
      const Icon = icons[index], rows = entries.filter(r => r.department === department);
      const items = new Map();
      for (const r of rows) {
        if (!items.has(r.itemId)) items.set(r.itemId,{ ...r, usedQuantity: 0, wastedQuantity: 0 });
        const item = items.get(r.itemId);
        item.usedQuantity = round(item.usedQuantity + r.usedQuantity);
        item.wastedQuantity = round(item.wastedQuantity + r.wastedQuantity);
      }
      return <article className={'panel simple-department-card usage-accent-' + index} key={department}>
        <div className="usage-card-heading"><span className="usage-card-icon"><Icon size={20}/></span><h3>{department}</h3></div>
        <p className="usage-count"><span className="usage-count-dot"/> {[...items.values()].filter(i => i.usedQuantity > 0).length} items used today</p>
        <div className="usage-card-items">{[...items.values()].map(i => <div className="usage-item" key={i.itemId}>
          <strong>{i.name}</strong><div className="usage-item-amounts">
            <span>Used <b>{quantityLabel(i.usedQuantity,i.unit)}</b></span>
            <span>Wasted <b>{quantityLabel(i.wastedQuantity,i.unit)}</b></span>
          </div>
        </div>)}</div>
        {!rows.length && <p className="usage-muted">No usage today.</p>}
        <div className="usage-card-metadata">
          <div className="usage-card-meta"><span>Last usage</span><strong>{rows.length ? usageEntryTimeLabel(rows[0]) : '—'}</strong></div>
          <div className="usage-card-meta"><span>Recorded by</span><strong>{rows[0]?.adminName || '—'}</strong></div>
        </div>
        <Link className="text-link" to={'/kitchen/department-consumption?department=' + encodeURIComponent(department)}>
          View details <ArrowRight size={15}/></Link>
      </article>;
    })}</div>
  </>;
}
