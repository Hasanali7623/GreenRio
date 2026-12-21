import { addMonths, monthEnd, round, timestampDate } from '../utils/dates.js';

export const LOSS_TYPES = ['DAMAGE', 'MISSING', 'EXPIRED', 'WASTAGE'];
export const TYPE_LABELS = {
  OPENING: 'Opening stock', IN: 'Stock IN', ISSUE: 'Banquet issue', RETURN: 'Banquet return',
  CONSUMPTION: 'Kitchen consumption', DAMAGE: 'Damage', MISSING: 'Missing',
  EXPIRED: 'Expired', WASTAGE: 'Wastage', ADJUSTMENT: 'Stock adjustment',
  DEPT_ISSUE: 'Department issue', DEPT_RETURN: 'Department return', DEPT_USED: 'Department consumption',
  DEPT_WASTE: 'Department wastage', DEPT_ADJUSTMENT: 'Department adjustment'
};
export function orderedTransactions(transactions) {
  return [...transactions].filter(t => !t.voidedAt).sort((a, b) => a.date.localeCompare(b.date) ||
    (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
}
export function applyTransaction(balance, t) {
  let { owned, issued } = balance;
  const q = Number(t.quantity);
  if (['OPENING', 'IN', 'DEPT_RETURN'].includes(t.type)) owned += q;
  else if (t.type === 'ISSUE') issued += q;
  else if (t.type === 'RETURN') issued -= q;
  else if (['CONSUMPTION', 'DEPT_ISSUE'].includes(t.type)) owned -= q;
  else if (LOSS_TYPES.includes(t.type)) {
    owned -= q;
    if (t.source === 'issued') issued -= q;
  } else if (t.type === 'ADJUSTMENT') owned += q;
  owned = round(owned); issued = round(issued);
  return { owned, issued, available: round(owned - issued) };
}
export function getBalance(transactions, itemId, { before, through, beforeOrder } = {}) {
  return orderedTransactions(transactions.filter(t => t.itemId === itemId &&
    (!before || t.date < before) && (!through || t.date <= through) &&
    (beforeOrder == null || t.date !== through || (t.order || 0) < beforeOrder)))
    .reduce(applyTransaction, { owned: 0, issued: 0, available: 0 });
}
export function validateTimeline(transactions, itemId) {
  let balance = { owned: 0, issued: 0, available: 0 };
  for (const t of orderedTransactions(transactions.filter(t => t.itemId === itemId))) {
    balance = applyTransaction(balance, t);
    if (balance.owned < 0 || balance.issued < 0 || balance.available < 0)
      throw new Error('This movement would exceed the available or issued stock on its date.');
  }
  return balance;
}
export function isLowStock(available, min) {
  return min != null && String(min).trim() !== '' && Number.isFinite(Number(min)) && available <= Number(min);
}
export function stockStatus(available, min) {
  if (available <= 0) return 'Out of stock';
  if (isLowStock(available, min)) return 'Low stock';
  return 'In stock';
}
export function countRange(kind, period) {
  return kind === 'monthly' ? [period + '-01', monthEnd(period)] : [period, period];
}
export function countKey(kind, period, category = 'Banquet') { return `${kind}:${period}:${category}`; }
export function buildCountRows(state, kind, period, category = 'Banquet') {
  const [start, end] = countRange(kind, period);
  return state.items.filter(i => i.category === category && (!i.deletedAt || timestampDate(i.deletedAt) >= start) &&
    (!i.createdDate || i.createdDate <= end)).map(item => {
    const inPeriod = state.transactions.filter(t => !t.voidedAt && t.itemId === item.id && t.date >= start && t.date <= end);
    const opening = getBalance(state.transactions, item.id, { before: start }).owned;
    const sum = types => round(inPeriod.filter(t => types.includes(t.type)).reduce((s, t) => s + Number(t.quantity), 0));
    const incoming = sum(['IN', 'OPENING']);
    const damaged = sum(['DAMAGE']);
    const lost = sum(['MISSING']);
    const wastage = sum(['DAMAGE', 'MISSING', 'EXPIRED', 'WASTAGE']);
    const consumption = sum(['CONSUMPTION']);
    const departmentIssued = sum(['DEPT_ISSUE']);
    const departmentReturned = sum(['DEPT_RETURN']);
    const reconciled = round(inPeriod.filter(t => t.type === 'ADJUSTMENT' && t.reconciliationId)
      .reduce((s, t) => s + Number(t.quantity), 0));
    const issued = getBalance(state.transactions, item.id, { through: end }).issued;
    const expected = round(opening + incoming + departmentReturned + reconciled -
      (kind === 'monthly' ? damaged + lost : consumption + wastage + departmentIssued));
    return { itemId: item.id, name: item.name, unit: item.unit, opening, incoming, damaged, lost, wastage,
      consumption, departmentIssued, departmentReturned, reconciled, issued, expected };
  });
}
export function stockAdjustments(row) {
  return round(Number(row.reconciled || 0) + Number(row.departmentReturned || 0) - Number(row.departmentIssued || 0));
}
export function previousPeriod(kind, period) {
  if (kind === 'monthly') return addMonths(period, -1);
  const d = new Date(period + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
export function expiryStatus(item, today, days = 7) {
  if (!item.expiryDate) return '';
  const diff = Math.round((Date.parse(item.expiryDate + 'T12:00:00Z') - Date.parse(today + 'T12:00:00Z')) / 86400000);
  if (diff < 0) return 'Expired';
  if (diff <= days) return 'Expiring soon';
  return '';
}
