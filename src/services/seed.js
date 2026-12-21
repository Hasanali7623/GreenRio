import admins from '../data/admins.json' with { type: 'json' };
import catalog from '../data/catalog.json' with { type: 'json' };
import { addDays, addMonths, monthEnd, todayIST, timeValueIST, round } from '../utils/dates.js';
import { buildCountRows, countKey, getBalance } from './ledger.js';
import { KITCHEN_DEPARTMENTS, estimatedCost } from './departmentLedger.js';

export function createSeed(now = new Date()) {
  const today = todayIST(now);
  const month = today.slice(0, 7);
  const state = {
    version: 1, items: [], transactions: [], logs: [], counts: [], drafts: {},
    departmentTransactions: [], departmentCounts: [], departmentDrafts: {}, departmentUsageRecords: [],
    settings: { businessName: 'Halitech', address: 'Mumbai, Maharashtra, India', phone: '', email: '',
      logo: '', lowStockAlerts: true, expiryAlerts: true, expiryDays: 7 }
  };
  let sequence = 0;
  const stamp = date => date === today ? now.toISOString() : `${date}T10:30:00+05:30`;
  const log = (action, item, date, previous = '', updated = '', remarks = '', admin = admins[sequence % 2]) => {
    state.logs.push({ id: `ACT-${String(++sequence).padStart(5, '0')}`, at: stamp(date),
      adminId: admin.id, adminName: admin.name, department: item?.department || 'Banquet',
      category: item?.category || 'Banquet', kitchenDepartment: item?.kitchenDepartment || '', itemName: item?.name || 'Stock count',
      action, previous, updated, remarks, order: sequence });
  };
  const prices = { 'C-001': 18, 'C-002': 35, 'C-003': 110, 'C-004': 260, 'C-005': 65, 'C-006': 145,
    'C-007': 330, 'C-008': 125, 'K-001': 95, 'K-002': 52, 'K-003': 140, 'K-004': 48,
    'K-005': 24, 'K-006': 135, 'K-007': 110, 'K-008': 0.32, 'K-009': 0.55, 'K-010': 760 };
  const tx = (item, type, quantity, date, extra = {}) => {
    const order = ++sequence;
    const admin = admins[state.transactions.length % 2];
    const before = getBalance(state.transactions, item.id);
    state.transactions.push({ id: `TXN-${String(order).padStart(5, '0')}`, itemId: item.id, type,
      quantity: round(quantity), date, at: stamp(date), order,
      ...(['OPENING', 'IN'].includes(type) && prices[item.id] != null ? { price: prices[item.id] } : {}), adminId: admin.id,
      adminName: admin.name, remarks: '', ...extra });
    if (type !== 'OPENING' && !extra.usageId) {
      const action = type === 'IN' ? 'Stock IN' : ['ISSUE','CONSUMPTION'].includes(type) ? 'Stock OUT' :
        type === 'RETURN' ? 'Returned' : type === 'DAMAGE' ? 'Damaged' : type === 'MISSING' ? 'Missing' :
        type === 'ADJUSTMENT' ? 'Updated' : 'Wastage';
      log(action, item, date, JSON.stringify(before), JSON.stringify(getBalance(state.transactions, item.id)),
        extra.remarks || extra.purpose || 'Sample stock movement', admin);
    }
    return state.transactions.at(-1);
  };
  function kitchenUsage(item, department, type, quantity, date, reason = '') {
    const id = 'USE-' + String(state.departmentUsageRecords.length + 1).padStart(5, '0');
    const before = getBalance(state.transactions, item.id).available;
    const event = tx(item, type === 'USED' ? 'CONSUMPTION' : 'WASTAGE', quantity, date,
      { kitchenDepartment: department, usageId: id, source: 'available', reason,
        unitCost: prices[item.id] ?? null, estimatedCost: type === 'WASTAGE' ? estimatedCost(quantity, prices[item.id] ?? null) : null });
    state.departmentUsageRecords.push({ id, source: 'central', submissionId: 'seed:' + id, itemId: item.id,
      department, date, usageTime: '', usedQuantity: type === 'USED' ? quantity : 0,
      wastedQuantity: type === 'WASTAGE' ? quantity : 0, reason, remarks: '',
      createdAt: event.at, adminId: event.adminId, adminName: event.adminName, eventIds: [event.id], order: event.order });
    log(type === 'USED' ? 'Consumption recorded' : 'Wastage recorded', { ...item, kitchenDepartment: department },
      date, String(before), String(getBalance(state.transactions, item.id).available), reason || 'Sample kitchen usage', admins.find(a => a.id === event.adminId));
  }
  const banquetStart = addMonths(month, -6) + '-01';
  const kitchenStart = addDays(today, -16);
  catalog.forEach((entry, index) => {
    const banquet = entry.category === 'Banquet';
    const date = banquet ? banquetStart : kitchenStart;
    const item = { id: entry.id, name: entry.name, category: entry.category,
      department: banquet ? 'Banquet' : 'Kitchen', unit: entry.unit, brand: entry.brand || '',
      minStock: entry.minStock, expiryDate: entry.expiryOffset == null ? '' : addDays(today, entry.expiryOffset),
      purchaseDate: date, createdDate: date, createdAt: stamp(date), createdBy: admins[index % 2].name,
      updatedBy: admins[index % 2].name, deletedAt: '' };
    state.items.push(item);
    log('Added', item, date, '', item.name);
    if (banquet) {
      tx(item, 'OPENING', entry.target + (index === 11 ? 5 : 12), date);
      for (let m = -5; m <= 0; m++) {
        const period = addMonths(month, m);
        const day = m === 0 ? today : period + '-05';
        const bought = Math.max(1, Math.round((index % 3 === 0 ? 4 : index % 3 === 1 ? 2 : 6) * [0.8, 1.1, 0.9, 1.35, 1.05, 1.2][m + 5]));
        tx(item, 'IN', bought, day, { supplier: 'Metro Hospitality Supply', invoice: `MH-${period.replace('-', '')}-${index + 1}` });
        if (index % 3 === 0) {
          const issued = [5, 8, 7, 11, 9, 7][m + 5];
          tx(item, 'ISSUE', issued, day, { event: 'Corporate dinner', purpose: 'Banquet event' });
          tx(item, 'RETURN', issued, day, { event: 'Corporate dinner' });
        }
        if (index % 4 === 0) tx(item, 'DAMAGE', 1, day, { source: 'available', remarks: 'Wear and tear' });
      }
      // Leave a small number of reusable items on issue for an upcoming event.
      if (index < 3) tx(item, 'ISSUE', [12, 4, 10][index], today, { event: 'Evening reception', purpose: 'Banquet event' });
    } else {
      const daily = [];
      for (let d = -7; d <= 0; d++) {
        const date = addDays(today, d);
        let q = 0;
        if (['K-001', 'K-002', 'K-003', 'K-004', 'K-005', 'K-006', 'K-007'].includes(entry.id)) {
          const base = { 'K-001': 6, 'K-002': 3, 'K-003': 1.5, 'K-004': 0.8, 'K-005': 0.3, 'K-006': 1.2, 'K-007': 0.6 }[entry.id];
          q = round(base * [0.8, 1.1, 0.9, 1.35, 1.05, 1.3, 0.95, 1.15][d + 7]);
        } else if (['K-008', 'K-009'].includes(entry.id)) q = (d + 8) * 8;
        else if (['C-003', 'C-004', 'C-006', 'C-007'].includes(entry.id)) q = round(0.25 * ((d + 8) % 3 + 1));
        else if (['C-001', 'C-002'].includes(entry.id)) q = 2 + ((d + 8) % 3);
        if (entry.id === 'C-007' && d === 0) q = 0;
        if (q) daily.push({ date, q });
      }
      const total = round(daily.reduce((s, v) => s + v.q, 0));
      const incoming = index % 3 === 0 && entry.target > 0 ? 5 : 0;
      const buffer = { 'K-001': 8, 'K-002': 5, 'K-003': 3, 'K-004': 2, 'K-005': 1,
        'K-006': 2, 'C-001': 12, 'C-002': 6, 'C-003': 2, 'C-004': 1, 'C-005': 1, 'C-006': 2 }[entry.id] || 0;
      tx(item, 'OPENING', round(entry.target + total + buffer + (index === 16 ? 1 : 0) - incoming), date);
      daily.forEach(v => {
        const department = KITCHEN_DEPARTMENTS[(index + Number(v.date.slice(-2))) % KITCHEN_DEPARTMENTS.length];
        kitchenUsage(item, department, 'USED', v.q, v.date);
      });
      if (incoming) tx(item, 'IN', incoming, today, { supplier: 'Fresh Supply Co.' });
      if (index === 16) {
        kitchenUsage(item, 'Chinese', 'WASTAGE', 1, today, 'Spillage');
      }
    }
  });
  // Complete historical counts from the same ledger used by the application.
  function finalize(kind, period, category, firstDifference = 0) {
    const rows = buildCountRows(state, kind, period, category);
    const admin = admins[kind === 'monthly' ? 0 : 1];
    const end = kind === 'monthly' ? monthEnd(period) : period;
    const snapshots = rows.map((r, index) => {
      const actual = round(r.expected + (index === 0 ? firstDifference : 0));
      const difference = round(actual - r.expected);
      if (difference) tx(state.items.find(i => i.id === r.itemId), 'ADJUSTMENT', difference, end, { remarks: 'Physical count adjustment' });
      return { ...r, actual, difference, remarks: difference < 0 ? 'Verified shortage' : difference > 0 ? 'Verified excess' : '' };
    });
    state.counts.push({ key: countKey(kind, period, category), kind, period, category, rows: snapshots,
      countedBy: admin.name, finalizedBy: admin.name, adminId: admin.id, finalizedAt: stamp(end), status: 'Finalized' });
    log('Finalized', { name: kind === 'monthly' ? 'Monthly banquet count' : `Daily ${category} count`,
      department: kind === 'monthly' ? 'Banquet' : 'Kitchen', category }, end, '', period, 'Physical count finalized', admin);
  }
  for (let m = -3; m <= -1; m++) finalize('monthly', addMonths(month, m), 'Banquet', m === -1 ? -1 : 0);
  for (let d = -7; d <= -1; d++) {
    for (const category of ['Cold Items', 'Kirana Items']) finalize('daily', addDays(today, d), category, d === -1 && category === 'Cold Items' ? -1 : d === -2 && category === 'Kirana Items' ? 0.5 : 0);
  }
  const find = id => state.items.find(i => i.id === id);
  tx(find('K-003'), 'IN', 5, today, { supplier: 'Fresh Supply Co.', invoice: 'FS-1042' });
  tx(find('B-001'), 'ISSUE', 16, today, { event: 'Evening reception', purpose: 'Banquet event' });
  kitchenUsage(find('K-002'), 'Punjabi', 'USED', 2.5, today);
  tx(find('C-001'), 'IN', 24, today, { supplier: 'Metro Hospitality Supply', invoice: 'MH-1048' });
  tx(find('B-003'), 'DAMAGE', 2, today, { source: 'available', remarks: 'Chipped plates' });
  tx(find('B-001'), 'RETURN', 6, today, { event: 'Evening reception' });
  kitchenUsage(find('C-005'), 'Chinese', 'WASTAGE', 0.5, today, 'Spillage');
  kitchenUsage(find('C-001'), 'Pantry', 'USED', 4, today);
  kitchenUsage(find('K-001'), 'Tandoor', 'USED', 3, today);
  kitchenUsage(find('K-001'), 'Tandoor', 'WASTAGE', 0.25, today, 'Overproduction');
  kitchenUsage(find('K-003'), 'Chinese', 'USED', 1, today);
  kitchenUsage(find('K-004'), 'Chapati', 'USED', 0.5, today);
  tx(find('K-003'), 'IN', 5, today, { supplier: 'Fresh Supply Co.', invoice: 'FS-1043' });
  // Usage time describes the actual use, independently of the record timestamp.
  const [hour, minute] = timeValueIST(now).split(':').map(Number);
  const todaysUsage = state.departmentUsageRecords.filter(r => r.date === today);
  state.departmentUsageRecords.forEach((record, index) => {
    const todayIndex = todaysUsage.indexOf(record);
    const minutes = todayIndex >= 0 ? Math.max(0, hour * 60 + minute - (todaysUsage.length - todayIndex) * 12) :
      8 * 60 + (index % 100);
    record.usageTime = String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
    for (const id of record.eventIds) {
      const event = state.transactions.find(t => t.id === id);
      if (event) event.usageTime = record.usageTime;
    }
  });
  state.kitchenConsolidation = { date: kitchenStart, at: now.toISOString(), adminId: admins[0].id, adminName: admins[0].name };
  return state;
}
