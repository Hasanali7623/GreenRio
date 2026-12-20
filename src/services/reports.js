import { buildCountRows, countKey, stockAdjustments } from './ledger.js';
import { KITCHEN_CATEGORIES, departmentUsageRows, usageEntryTimeLabel } from './departmentLedger.js';
import { formatDate, quantityLabel } from '../utils/dates.js';

export const REPORTS = [
  { name: 'Monthly Banquet Stock Report', source: 'monthly', monthly: true },
  { name: 'Daily Kitchen Stock Report', source: 'daily' },
  { name: 'Department-wise Daily Usage Report', source: 'dept-daily', departmentReport: true },
  { name: 'Department-wise Wastage Report', source: 'dept-waste', departmentReport: true }
];

function matches(row, filters) {
  const department = filters.kitchenDepartment || filters.department;
  return (!department || department === 'All departments' || row.department === department) &&
    (!filters.category || filters.category === 'All categories' || row.category === filters.category) &&
    (!filters.admin || filters.admin === 'All admins' || row.admin === filters.admin) &&
    (!filters.item || String(row.item || '').toLowerCase().includes(filters.item.toLowerCase()));
}
export function reportRows(state, definition, filters = {}) {
  const { source } = definition;
  let rows = [];
  const date = filters.date || filters.to || filters.from;
  if (source === 'monthly') {
    const month = filters.month || date?.slice(0,7);
    if (!month) return [];
    const record = state.counts.find(c => c.key === countKey('monthly',month,'Banquet'));
    rows = (record?.rows || buildCountRows(state,'monthly',month,'Banquet')).map(r => ({
      ...r, id: month + ':' + r.itemId, date: month + '-01', department: 'Banquet', category: 'Banquet',
      item: r.name, admin: record?.finalizedBy || '', status: record ? 'Finalized' : 'Pending'
    }));
  } else if (source === 'daily') {
    if (!date) return [];
    for (const category of KITCHEN_CATEGORIES) {
      const record = state.counts.find(c => c.key === countKey('daily',date,category));
      rows.push(...(record?.rows || buildCountRows(state,'daily',date,category)).map(r => ({
        ...r, id: date + ':' + category + ':' + r.itemId, date, department: 'Central kitchen', category,
        item: r.name, received: r.incoming, adjustments: stockAdjustments(r), used: r.consumption,
        wasted: r.wastage, closing: r.actual ?? r.expected, admin: record?.finalizedBy || '', status: record ? 'Finalized' : 'Pending'
      })));
    }
  } else if (definition.departmentReport) {
    rows = departmentUsageRows(state).filter(r => (!filters.from || r.date >= filters.from) &&
      (!filters.to || r.date <= filters.to) && (!filters.date || r.date === filters.date) &&
      (source === 'dept-waste' ? r.wastedQuantity > 0 : r.usedQuantity > 0)).map(r => ({
        ...r, item: r.name, admin: r.adminName, quantity: source === 'dept-waste' ? r.wastedQuantity : r.usedQuantity,
        time: usageEntryTimeLabel(r)
      }));
  }
  return rows.filter(r => matches(r,filters));
}
export function reportColumns(definition) {
  if (definition.source === 'monthly') return [
    ['item','Item'],['unit','Unit'],['opening','Opening'],['incoming','Purchased'],['damaged','Damaged'],
    ['lost','Missing'],['expected','Expected'],['actual','Physical'],['difference','Difference'],['status','Status']
  ];
  if (definition.source === 'daily') return [
    ['department','Stock location'],['category','Category'],['item','Item'],['unit','Unit'],['opening','Opening'],
    ['received','Stock IN'],['used','Used'],['wasted','Waste / loss'],['adjustments','Stock adjustments'],['closing','Closing'],['status','Status']
  ];
  return [['date','Date'],['time','Usage time'],['department','Department'],['category','Category'],['item','Item'],
    ['quantity',definition.source === 'dept-waste' ? 'Wasted' : 'Used'],
    ...(definition.source === 'dept-waste' ? [['reason','Reason']] : []),['admin','Recorded by']];
}
const quantities = ['quantity','opening','incoming','departmentIssued','departmentReturned','damaged','lost','consumption',
  'wastage','adjustments','expected','actual','difference','received','issued','used','wasted','returned','closing'];
export function reportCell(row, key) {
  if (key === 'date') return formatDate(row.date);
  if (quantities.includes(key)) return row[key] == null ? '—' : quantityLabel(Number(row[key]),row.unit);
  return row[key] == null || row[key] === '' ? '—' : row[key];
}
