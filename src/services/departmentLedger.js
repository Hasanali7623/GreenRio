import { round, roundConverted, compatibleQuantity, isTime, timeValueIST, timeIST, timestampDate, usageTimeLabel } from '../utils/dates.js';
import { orderedTransactions } from './ledger.js';

// Active departments are used for new entries. Retired names remain available
// for historical records and reconciliation of older installations.
export const KITCHEN_DEPARTMENTS = ['Punjabi', 'Pantry', 'Chinese', 'Tandoor', 'Chapati'];
export const RETIRED_KITCHEN_DEPARTMENTS = ['South Indian'];
export const isKnownKitchenDepartment = name =>
  KITCHEN_DEPARTMENTS.includes(name) || RETIRED_KITCHEN_DEPARTMENTS.includes(name);
export function kitchenDepartmentFilterOptions(state) {
  const recorded = new Set([
    ...(state.departmentUsageRecords || []).map(r => r.department),
    ...(state.departmentTransactions || []).map(r => r.department),
    ...(state.departmentCounts || []).map(r => r.department),
    ...Object.values(state.departmentDrafts || {}).map(r => r.department),
    ...(state.transactions || []).map(r => r.kitchenDepartment),
    ...(state.logs || []).map(r => r.kitchenDepartment)
  ]);
  return [...KITCHEN_DEPARTMENTS, ...RETIRED_KITCHEN_DEPARTMENTS.filter(d => recorded.has(d))];
}
export const kitchenDepartmentLabel = name =>
  RETIRED_KITCHEN_DEPARTMENTS.includes(name) ? name + ' (archived)' : name;
export const KITCHEN_CATEGORIES = ['Cold Items', 'Kirana Items'];
export const WASTAGE_REASONS = ['Overproduction', 'Expired item', 'Spoiled item', 'Cooking mistake', 'Spillage', 'Other'];
export const activeDepartmentTransactions = state => (state.departmentTransactions || []).filter(t => !t.voidedAt);
export function orderedDepartmentTransactions(transactions) {
  return [...transactions].filter(t => !t.voidedAt).sort((a, b) => a.date.localeCompare(b.date) ||
    (a.order || 0) - (b.order || 0) || a.id.localeCompare(b.id));
}
export function departmentDelta(t) {
  if (t.type === 'ISSUE' || t.type === 'ADJUSTMENT') return Number(t.quantity);
  if (['USED', 'WASTAGE', 'RETURN'].includes(t.type)) return -Number(t.quantity);
  return 0;
}
export function departmentBalance(state, department, itemId, { before, through, beforeOrder } = {}) {
  return orderedDepartmentTransactions((state.departmentTransactions || []).filter(t => t.department === department &&
    t.itemId === itemId && (!before || t.date < before) && (!through || t.date <= through) &&
    (beforeOrder == null || t.date !== through || (t.order || 0) < beforeOrder)))
    .reduce((balance, t) => round(balance + departmentDelta(t)), 0);
}
export function validateDepartmentTimeline(state, department, itemId) {
  let balance = 0;
  const rows = orderedDepartmentTransactions((state.departmentTransactions || []).filter(t =>
    t.department === department && t.itemId === itemId));
  for (const t of rows) {
    balance = round(balance + departmentDelta(t));
    if (balance < 0) throw new Error('This movement exceeds the department stock available on its date.');
  }
  return balance;
}
export function departmentCountRows(state, department, date) {
  const events = activeDepartmentTransactions(state).filter(t => t.department === department && t.date <= date);
  const ids = new Set(events.map(t => t.itemId));
  return state.items.filter(i => ids.has(i.id)).map(item => {
    const opening = departmentBalance(state, department, item.id, { before: date });
    const day = events.filter(t => t.itemId === item.id && t.date === date);
    const sum = type => round(day.filter(t => t.type === type).reduce((s, t) => s + Number(t.quantity), 0));
    const received = sum('ISSUE'), used = sum('USED'), wasted = sum('WASTAGE'), returned = sum('RETURN');
    // Adjustments are only included in finalized snapshots, never counted twice in a draft.
    const remaining = round(opening + received - used - wasted - returned);
    const last = orderedDepartmentTransactions(day).at(-1);
    return { itemId: item.id, name: item.name, category: item.category, unit: item.unit, opening, received,
      used, wasted, returned, remaining, reason: day.filter(t => t.type === 'WASTAGE').map(t => t.reason).filter(Boolean).join(', '),
      remarks: day.filter(t => t.remarks).map(t => t.remarks).join(' · '), recordedBy: last?.adminName || '' };
  }).filter(r => r.opening !== 0 || events.some(t => t.itemId === r.itemId && t.date === date && t.type !== 'ADJUSTMENT'));
}

// Moving average cost is unknown whenever the available pool includes unpriced stock.
function addCost(pool, quantity, unitCost) {
  if (quantity <= 0) return pool;
  const known = unitCost !== null && unitCost !== undefined && unitCost !== '' && Number.isFinite(Number(unitCost));
  const cost = pool.quantity === 0 ? (known ? Number(unitCost) : null) :
    pool.cost == null || !known ? null : (pool.quantity * pool.cost + quantity * Number(unitCost)) / (pool.quantity + quantity);
  return { quantity: round(pool.quantity + quantity), cost };
}
function removeCost(pool, quantity) {
  const remaining = round(pool.quantity - quantity);
  return { quantity: remaining, cost: remaining === 0 ? null : pool.cost };
}
export function centralUnitCost(state, itemId, through, beforeOrder) {
  let pool = { quantity: 0, cost: null };
  for (const t of orderedTransactions(state.transactions.filter(t => t.itemId === itemId && (!through || t.date <= through) &&
    (beforeOrder == null || t.date !== through || (t.order || 0) < beforeOrder)))) {
    const q = Number(t.quantity);
    if (['OPENING', 'IN', 'DEPT_RETURN'].includes(t.type)) pool = addCost(pool, q, t.type === 'DEPT_RETURN' ? t.unitCost : t.price);
    else if (t.type === 'ADJUSTMENT') pool = q >= 0 ? addCost(pool, q, t.reconciliationId ? t.unitCost : pool.cost) : removeCost(pool, -q);
    else if (['DEPT_ISSUE', 'CONSUMPTION', 'DAMAGE', 'MISSING', 'EXPIRED', 'WASTAGE'].includes(t.type)) pool = removeCost(pool, q);
  }
  return pool.cost;
}
export function departmentUnitCost(state, department, itemId, through, beforeOrder) {
  let pool = { quantity: 0, cost: null };
  for (const t of orderedDepartmentTransactions((state.departmentTransactions || []).filter(t =>
    t.department === department && t.itemId === itemId && (!through || t.date <= through) &&
    (beforeOrder == null || t.date !== through || (t.order || 0) < beforeOrder)))) {
    const q = Number(t.quantity);
    if (t.type === 'ISSUE') pool = addCost(pool, q, t.unitCost);
    else if (t.type === 'ADJUSTMENT') pool = q >= 0 ? addCost(pool, q, pool.cost) : removeCost(pool, -q);
    else pool = removeCost(pool, q);
  }
  return pool.cost;
}
export function estimatedCost(quantity, unitCost) {
  return unitCost == null ? null : Math.round((Number(quantity) * Number(unitCost) + Number.EPSILON) * 100) / 100;
}
export function quantitiesByUnit(rows, field = 'quantity') {
  const totals = {};
  for (const row of rows) {
    if (!row.unit || row[field] == null) continue;
    const [q, unit] = compatibleQuantity(Number(row[field]), row.unit);
    totals[unit] = roundConverted((totals[unit] || 0) + q);
  }
  return totals;
}
// Legacy records have a creation timestamp but no actual usage time. Keep that
// distinction visible while using the recorded time as a sorting fallback.
export function usageEntryTimeLabel(row) {
  if (isTime(row.usageTime)) return usageTimeLabel(row.usageTime);
  return row.createdAt && timestampDate(row.createdAt) === row.date
    ? 'Recorded ' + timeIST(row.createdAt) : 'Time not recorded';
}
function usageSortTime(row) {
  if (isTime(row.usageTime)) return row.usageTime;
  return row.createdAt && timestampDate(row.createdAt) === row.date ? timeValueIST(new Date(row.createdAt)) : '';
}

// A usage entry may contain both a used and a wasted ledger movement. Older
// installations also have individual movements, which remain visible here.
export function departmentUsageRows(state) {
  const items = Object.fromEntries(state.items.map(i => [i.id, i]));
  const records = (state.departmentUsageRecords || []).filter(r => !r.voidedAt).map(r => ({ ...r, legacy: false }));
  const legacy = activeDepartmentTransactions(state).filter(t => !t.usageId && ['USED', 'WASTAGE'].includes(t.type))
    .map(t => ({ id: t.id, itemId: t.itemId, department: t.department, date: t.date, usageTime: t.usageTime || '',
      usedQuantity: t.type === 'USED' ? t.quantity : 0, wastedQuantity: t.type === 'WASTAGE' ? t.quantity : 0,
      reason: t.reason || '', remarks: t.remarks || '', createdAt: t.at, adminId: t.adminId, adminName: t.adminName,
      order: t.order, legacy: true }));
  return [...records, ...legacy].filter(r => items[r.itemId]).map(r => ({ ...r, item: items[r.itemId],
    category: items[r.itemId].category, name: items[r.itemId].name, unit: items[r.itemId].unit,
    status: (r.source === 'central'
      ? state.counts.some(c => c.kind === 'daily' && c.category === items[r.itemId].category && (c.cutoff || c.period) >= r.date)
      : (state.departmentCounts || []).some(c => c.department === r.department && c.date === r.date)) ? 'Finalized' : 'Pending' }))
    .sort((a,b) => b.date.localeCompare(a.date) || usageSortTime(b).localeCompare(usageSortTime(a)) ||
      (b.createdAt || '').localeCompare(a.createdAt || '') || (b.order || 0) - (a.order || 0));
}

// Transfer entries already appear in the central ledger. Include only department-only
// movements here so a combined history never duplicates an internal transfer.
export function stockHistoryTransactions(state) {
  const types = { USED: 'DEPT_USED', WASTAGE: 'DEPT_WASTE', ADJUSTMENT: 'DEPT_ADJUSTMENT' };
  const departmentOnly = activeDepartmentTransactions(state).filter(t => types[t.type] && !t.reconciliationId).map(t => ({
    ...t, type: types[t.type], kitchenDepartment: t.department, departmentTransactionId: t.id
  }));
  return [...orderedTransactions(state.transactions), ...departmentOnly].sort((a,b) =>
    b.date.localeCompare(a.date) || Date.parse(b.at || '') - Date.parse(a.at || '') || (b.order || 0) - (a.order || 0));
}
