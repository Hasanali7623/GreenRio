import admins from '../data/admins.json' with { type: 'json' };
import { createSeed } from './seed.js';
import { todayIST, timeValueIST, isTime, isDate, round, UNITS } from '../utils/dates.js';
import { getBalance, validateTimeline, LOSS_TYPES, buildCountRows, countKey, countRange } from './ledger.js';
import { KITCHEN_DEPARTMENTS, KITCHEN_CATEGORIES, WASTAGE_REASONS, departmentBalance,
  validateDepartmentTimeline, centralUnitCost, departmentUnitCost, estimatedCost } from './departmentLedger.js';
import { migrateKitchenDepartments } from './departmentMigration.js';

export const STORAGE_KEY = 'halitech.stock.demo.v1';
const categories = ['Banquet', 'Cold Items', 'Kirana Items'];
const clone = value => JSON.parse(JSON.stringify(value));
function required(condition, message) { if (!condition) throw new Error(message); }
function numeric(value, label, allowZero = false) {
  const n = Number(value);
  required(value !== '' && value != null && Number.isFinite(n) && (allowZero ? n >= 0 : n > 0) &&
    n <= 100000000 && Math.abs(n * 1000 - Math.round(n * 1000)) < 0.000001,
  `${label} must be ${allowZero ? 'zero or greater' : 'greater than zero'} with up to three decimal places.`);
  return round(n);
}
function stockAlert(value, category) {
  if (category !== 'Banquet' && (value == null || String(value).trim() === '')) return null;
  return numeric(value, category === 'Banquet' ? 'Minimum stock' : 'Low stock alert', true);
}
function actorFor(actor) {
  const admin = admins.find(a => a.id === actor?.id);
  required(admin, 'Please sign in with an authorized demo admin account.');
  return admin;
}
function nextId(list, prefix) {
  const highest = list.reduce((n, row) => {
    const match = String(row.id).match(new RegExp('^' + prefix + '-(\\d+)$'));
    return match ? Math.max(n, Number(match[1])) : n;
  }, 0);
  return `${prefix}-${String(highest + 1).padStart(5, '0')}`;
}
function itemPrefix(category) { return category === 'Banquet' ? 'B' : category === 'Cold Items' ? 'C' : 'K'; }

export function createMockService(storage, clock = () => new Date()) {
  const today = () => todayIST(clock());
  function read() {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw !== null) {
      let parsed;
      try { parsed = JSON.parse(raw); }
      catch { throw new Error('Saved inventory could not be read. Existing data has been left untouched.'); }
      if (parsed?.version === 1 && ['items','transactions','logs','counts'].every(key => Array.isArray(parsed[key])) && parsed.drafts && parsed.settings) {
        let changed = false;
        // Preserve existing inventory, counts and audit history when adding department support.
        for (const key of ['departmentTransactions', 'departmentCounts', 'departmentUsageRecords']) {
          if (parsed[key] != null && !Array.isArray(parsed[key]))
            throw new Error('Saved kitchen history has an unsupported format. Existing data has been left untouched.');
          if (parsed[key] == null) { parsed[key] = []; changed = true; }
        }
        if (parsed.departmentDrafts != null && (typeof parsed.departmentDrafts !== 'object' || Array.isArray(parsed.departmentDrafts)))
          throw new Error('Saved kitchen drafts have an unsupported format. Existing data has been left untouched.');
        if (parsed.departmentDrafts == null) {
          parsed.departmentDrafts = {}; changed = true;
        }
        if (migrateKitchenDepartments(parsed)) changed = true;
        if (changed) storage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        return parsed;
      }
      throw new Error('Saved inventory has an unsupported format. Existing data has been left untouched.');
    }
    const seed = createSeed(clock());
    storage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
  function write(fn, actor) {
    const admin = actorFor(actor);
    const state = clone(read());
    const result = fn(state, admin);
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { state, result };
  }
  function audit(state, admin, action, item, previous, updated, remarks = '') {
    state.logs.push({ id: nextId(state.logs, 'ACT'), at: clock().toISOString(), adminId: admin.id, adminName: admin.name,
      department: item?.department || '', kitchenDepartment: item?.kitchenDepartment || '', category: item?.category || '', itemName: item?.name || '',
      action, previous: previous == null ? '' : String(previous), updated: updated == null ? '' : String(updated),
      remarks, order: state.logs.reduce((max, row) => Math.max(max, row.order || 0), 0) + 1 });
  }
  function activeItem(state, id) {
    const item = state.items.find(i => i.id === id && !i.deletedAt);
    required(item, 'Select an active inventory item.');
    return item;
  }
  function validDate(date) {
    required(isDate(date) && date <= today(), 'Choose a valid date that is not in the future.');
  }
  function unlocked(state, category, date) {
    const lock = state.counts.filter(c => c.category === category && (c.cutoff || countRange(c.kind, c.period)[1]) >= date);
    required(!lock.length, 'This date is covered by a finalized stock count. Choose a later date.');
  }
  function addTransaction(state, admin, item, type, quantity, data = {}) {
    const t = { ...data, id: nextId(state.transactions, 'TXN'), itemId: item.id, type, quantity: round(quantity),
      date: data.date || today(), at: clock().toISOString(), adminId: admin.id, adminName: admin.name,
      order: data.order ?? state.transactions.reduce((max, row) => Math.max(max, row.order || 0), 0) + 1 };
    state.transactions.push(t);
    validateTimeline(state.transactions, item.id);
    item.updatedBy = admin.name;
    item.updatedAt = clock().toISOString();
    return t;
  }
  function departmentItem(state, data) {
    required(KITCHEN_DEPARTMENTS.includes(data.department), 'Select a valid kitchen department.');
    const item = activeItem(state, data.itemId);
    required(KITCHEN_CATEGORIES.includes(item.category), 'Select a kitchen inventory item.');
    return item;
  }
  function departmentAuditItem(item, department) {
    return { ...item, kitchenDepartment: department };
  }
  function consolidateKitchen(state, admin) {
    if (state.kitchenConsolidation) return;
    const date = today();
    // Old issues already reduced central stock. Return only the outstanding
    // balance with paired adjustments; leave every original record untouched.
    const locations = new Map();
    for (const event of state.departmentTransactions) {
      const key = event.department + ':' + event.itemId;
      locations.set(key, { department: event.department, itemId: event.itemId });
    }
    for (const { department, itemId } of locations.values()) {
      validateDepartmentTimeline(state, department, itemId);
      const quantity = departmentBalance(state, department, itemId, { through: date });
      if (!quantity) continue;
      const item = state.items.find(i => i.id === itemId);
      required(item && !item.deletedAt && KITCHEN_CATEGORIES.includes(item.category) &&
        typeof department === 'string' && department.trim(), 'An outstanding department balance needs review before kitchen stock can be consolidated.');
      const before = getBalance(state.transactions, itemId).available;
      const reconciliationId = 'KITCHEN-' + itemId + '-' + department.replaceAll(' ', '-');
      const unitCost = departmentUnitCost(state, department, itemId, date);
      const central = addTransaction(state, admin, item, 'ADJUSTMENT', quantity, { date, reconciliationId,
        kitchenDepartment: department, unitCost, remarks: 'Outstanding department stock returned to central inventory' });
      state.departmentTransactions.push({ id: nextId(state.departmentTransactions, 'DPT'), itemId, department,
        type: 'ADJUSTMENT', quantity: -quantity, date, at: clock().toISOString(), adminId: admin.id,
        adminName: admin.name, reconciliationId, centralTransactionId: central.id,
        remarks: 'Kitchen stock reconciliation', order: state.departmentTransactions.reduce((n,t) => Math.max(n,t.order || 0),0) + 1 });
      validateDepartmentTimeline(state, department, itemId);
      audit(state, admin, 'Updated', departmentAuditItem(item, department),
        JSON.stringify({ centralStock: before, departmentStock: quantity }),
        JSON.stringify({ centralStock: round(before + quantity), departmentStock: 0 }),
        'Kitchen stock reconciliation');
    }
    state.kitchenConsolidation = { date, at: clock().toISOString(), adminId: admin.id, adminName: admin.name };
  }
  function addUsage(state, admin, data, previous = null) {
    consolidateKitchen(state, admin);
    const item = departmentItem(state, data);
    validDate(data.date);
    required(data.date >= state.kitchenConsolidation.date, 'Entries before kitchen consolidation are preserved as read-only history.');
    unlocked(state, item.category, data.date);
    required(isTime(data.usageTime), 'Choose a valid usage time.');
    const now = clock();
    required(data.date !== todayIST(now) || data.usageTime <= timeValueIST(now), 'Usage time cannot be in the future.');
    const usedQuantity = numeric(data.usedQuantity ?? 0, 'Used quantity', true);
    const wastedQuantity = numeric(data.wastedQuantity ?? 0, 'Wasted quantity', true);
    required(usedQuantity > 0 || wastedQuantity > 0, 'Enter a used or wasted quantity.');
    const submissionId = String(data.submissionId || '').trim();
    required(submissionId && submissionId.length <= 150, 'A valid submission reference is required.');
    const allUsage = [...state.departmentUsageRecords, ...(state.retainedKitchenUsageRecords || [])];
    required(!allUsage.some(r => r.submissionId === submissionId), 'This usage entry has already been recorded.');
    const reason = String(data.reason || '').trim();
    const remarks = String(data.remarks || '').trim().slice(0, 500);
    if (wastedQuantity) {
      required(WASTAGE_REASONS.includes(reason), 'Select a wastage reason.');
      required(reason !== 'Other' || remarks.length >= 3, 'Describe the other wastage reason in remarks.');
    }
    required(!usedQuantity || !item.expiryDate || item.expiryDate >= data.date, 'Expired items must be recorded as wastage.');
    const before = getBalance(state.transactions, item.id, { through: data.date }).available;
    required(round(usedQuantity + wastedQuantity) <= before, 'Used and wasted quantities exceed available central stock.');
    const id = nextId(allUsage, 'USE');
    const unitCost = centralUnitCost(state, item.id, data.date);
    const events = [];
    for (const [type, quantity] of [['CONSUMPTION', usedQuantity], ['WASTAGE', wastedQuantity]]) {
      if (!quantity) continue;
      const old = previous?.find(t => t.type === type && t.itemId === item.id && t.date === data.date);
      events.push(addTransaction(state, admin, item, type, quantity, { date: data.date, source: 'available',
        kitchenDepartment: data.department, usageId: id, usageTime: data.usageTime, unitCost,
        ...(type === 'WASTAGE' ? { reason, estimatedCost: estimatedCost(quantity, unitCost) } : {}),
        remarks, ...(old ? { order: old.order } : {}) }));
    }
    const record = { id, source: 'central', submissionId, itemId: item.id, department: data.department, date: data.date,
      usageTime: data.usageTime, usedQuantity, wastedQuantity, reason: wastedQuantity ? reason : '', remarks,
      createdAt: now.toISOString(), adminId: admin.id, adminName: admin.name, eventIds: events.map(t => t.id),
      order: events.at(-1).order };
    state.departmentUsageRecords.push(record);
    const after = getBalance(state.transactions, item.id, { through: data.date }).available;
    if (usedQuantity) audit(state, admin, 'Consumption recorded', departmentAuditItem(item, data.department),
      String(before), String(round(before - usedQuantity)), 'Usage ' + id);
    if (wastedQuantity) audit(state, admin, 'Wastage recorded', departmentAuditItem(item, data.department),
      String(round(after + wastedQuantity)), String(after), [reason, remarks].filter(Boolean).join(' · '));
    return record;
  }
  function voidUsage(state, admin, id, reason) {
    const record = state.departmentUsageRecords.find(r => r.id === id && !r.voidedAt);
    required(record && record.source === 'central', 'Earlier department entries are read-only.');
    required(KITCHEN_DEPARTMENTS.includes(record.department), 'Archived department entries are read-only.');
    required(String(reason || '').trim().length >= 3, 'Enter a reason of at least 3 characters.');
    const item = activeItem(state, record.itemId);
    unlocked(state, item.category, record.date);
    const events = record.eventIds.map(eventId => {
      const event = state.transactions.find(t => t.id === eventId && t.usageId === id && !t.voidedAt);
      required(event, 'The linked usage transaction was not found.');
      return event;
    });
    const voidFields = { voidedAt: clock().toISOString(), voidedBy: admin.name, voidedById: admin.id, voidReason: String(reason).trim() };
    events.forEach(event => Object.assign(event, voidFields));
    Object.assign(record, voidFields);
    item.updatedBy = admin.name;
    item.updatedAt = clock().toISOString();
    return events;
  }
  function addItemInternal(state, admin, data) {
    const name = String(data.name || '').trim();
    required(name.length >= 2 && name.length <= 100, 'Item name must contain 2–100 characters.');
    required(categories.includes(data.category), 'Select a valid category.');
    const unit = data.category === 'Banquet' ? 'Piece' : data.unit;
    required(UNITS.includes(unit), 'Select a supported unit.');
    const minStock = stockAlert(data.minStock, data.category);
    const date = data.date || today();
    validDate(date);
    unlocked(state, data.category, date);
    const expiry = data.category === 'Cold Items' ? (data.expiryDate || '') : '';
    required(!expiry || (isDate(expiry) && expiry >= date), 'Expiry must be on or after the purchase date.');
    const brand = data.category === 'Cold Items' ? String(data.brand || '').trim().slice(0, 80) : '';
    required(!state.items.some(i => !i.deletedAt && i.category === data.category &&
      i.name.toLowerCase() === name.toLowerCase() && (data.category !== 'Cold Items' ||
        (i.expiryDate === expiry && i.brand.toLowerCase() === brand.toLowerCase()))),
    'An item with this name and batch already exists. Record Stock IN to add quantity.');
    const initial = numeric(data.initialQuantity === '' ? 0 : data.initialQuantity ?? 0, 'Opening stock', true);
    const initialPrice = data.initialPrice === '' || data.initialPrice == null ? '' : numeric(data.initialPrice, 'Unit purchase price', true);
    const item = { id: nextId(state.items, itemPrefix(data.category)), name, category: data.category,
      department: data.category === 'Banquet' ? 'Banquet' : 'Kitchen', unit, minStock, brand, expiryDate: expiry,
      purchaseDate: date, createdDate: date, createdAt: clock().toISOString(), createdBy: admin.name,
      updatedBy: admin.name, deletedAt: '' };
    state.items.push(item);
    audit(state, admin, 'Added', item, '', JSON.stringify({ name, available: 0, issued: 0 }), 'Inventory item added');
    if (initial > 0) {
      addTransaction(state, admin, item, 'IN', initial, { date, price: initialPrice, remarks: 'Initial stock' });
      audit(state, admin, 'Stock IN', item, '0', String(initial), 'Initial stock');
    }
    return item;
  }
  return {
    read,
    addItem(data, actor) { return write((state, admin) => addItemInternal(state, admin, data), actor); },
    editItem(id, data, actor) {
      return write((state, admin) => {
        const item = activeItem(state, id);
        const name = String(data.name || '').trim();
        required(name.length >= 2 && name.length <= 100, 'Item name must contain 2–100 characters.');
        const minStock = stockAlert(data.minStock, item.category);
        const brand = item.category === 'Cold Items' ? String(data.brand || '').trim().slice(0, 80) : '';
        const expiryDate = item.category === 'Cold Items' ? (data.expiryDate || '') : '';
        required(!expiryDate || isDate(expiryDate), 'Choose a valid expiry date.');
        required(!state.items.some(i => i.id !== id && !i.deletedAt && i.category === item.category &&
          i.name.toLowerCase() === name.toLowerCase() && (item.category !== 'Cold Items' ||
            (i.expiryDate === expiryDate && i.brand.toLowerCase() === brand.toLowerCase()))),
        'An item with this name and batch already exists.');
        const available = getBalance(state.transactions, id).available;
        const previous = JSON.stringify({ name: item.name, minStock: item.minStock, brand: item.brand, expiryDate: item.expiryDate, available });
        Object.assign(item, { name, minStock, brand, expiryDate, updatedBy: admin.name, updatedAt: clock().toISOString() });
        audit(state, admin, 'Updated', item, previous, JSON.stringify({ name, minStock, brand, expiryDate, available }), 'Item details updated');
      }, actor);
    },
    deleteItem(id, reason, actor) {
      return write((state, admin) => {
        const item = activeItem(state, id);
        const balance = getBalance(state.transactions, id);
        required(balance.owned === 0 && balance.issued === 0 &&
          [...new Set(state.departmentTransactions.filter(t => t.itemId === id).map(t => t.department))]
            .every(d => departmentBalance(state, d, id) === 0),
          'Resolve all remaining central and department stock and outstanding issues before deleting this item.');
        required(String(reason || '').trim().length >= 3, 'Enter a deletion reason of at least 3 characters.');
        Object.assign(item, { deletedAt: clock().toISOString(), deletedBy: admin.name, deletedById: admin.id,
          deletionReason: String(reason).trim(), updatedBy: admin.name });
        audit(state, admin, 'Deleted', item, JSON.stringify({ name: item.name, available: balance.available, issued: balance.issued }),
          JSON.stringify({ status: 'Archived', available: balance.available, issued: balance.issued }), String(reason).trim());
      }, actor);
    },
    movement(data, actor) {
      return write((state, admin) => {
        let item = activeItem(state, data.itemId);
        const type = data.type;
        required(['IN', 'ISSUE', 'RETURN', 'CONSUMPTION', ...LOSS_TYPES].includes(type), 'Select a valid movement type.');
        validDate(data.date);
        unlocked(state, item.category, data.date);
        const quantity = numeric(data.quantity, 'Quantity');
        required(!['ISSUE', 'RETURN'].includes(type) || item.category === 'Banquet', 'Issues and returns are for banquet items.');
        required(type !== 'CONSUMPTION' || item.category !== 'Banquet', 'Banquet items are issued and returned.');
        required(item.category === 'Banquet' || !['CONSUMPTION', ...LOSS_TYPES].includes(type),
          'Use Record usage for kitchen consumption and wastage.');
        required(!['EXPIRED', 'WASTAGE'].includes(type) || item.category !== 'Banquet', 'Use damage or missing for banquet items.');
        if (LOSS_TYPES.includes(type)) required(String(data.reason || '').trim().length >= 3, 'Enter a reason for this loss.');
        if (['ISSUE', 'CONSUMPTION'].includes(type)) required(String(data.purpose || '').trim().length >= 2, 'Enter the purpose of this movement.');
        if (type === 'ISSUE') required(String(data.event || '').trim().length >= 2, 'Enter the banquet event name.');
        const price = data.price === '' || data.price == null ? '' : numeric(data.price, 'Purchase price', true);
        if (type === 'IN' && item.category === 'Cold Items' && data.expiryDate != null && data.expiryDate !== item.expiryDate) {
          required(!data.expiryDate || (isDate(data.expiryDate) && data.expiryDate >= data.date), 'Expiry must be on or after the purchase date.');
          const batch = state.items.find(i => !i.deletedAt && i.category === 'Cold Items' &&
            i.name.toLowerCase() === item.name.toLowerCase() && i.brand === item.brand &&
            i.unit === item.unit && i.expiryDate === data.expiryDate);
          item = batch || addItemInternal(state, admin, { name: item.name, category: item.category, unit: item.unit,
            brand: item.brand, minStock: item.minStock, expiryDate: data.expiryDate, date: data.date, initialQuantity: 0 });
        } else if (type === 'IN' && item.category === 'Cold Items' && item.expiryDate) {
          required(item.expiryDate >= data.date, 'Choose a new expiry date for this purchase batch.');
        }
        const before = getBalance(state.transactions, item.id);
        const atDate = getBalance(state.transactions, item.id, { through: data.date });
        if (type === 'RETURN' || (LOSS_TYPES.includes(type) && data.source === 'issued')) {
          required(item.category === 'Banquet' && quantity <= atDate.issued, 'Quantity exceeds the outstanding issued stock.');
        } else if (['ISSUE', 'CONSUMPTION', ...LOSS_TYPES].includes(type)) {
          required(quantity <= atDate.available, 'Quantity exceeds the available stock.');
        }
        const t = addTransaction(state, admin, item, type, quantity, {
          date: data.date, remarks: String(data.remarks || '').trim(), reason: String(data.reason || '').trim(),
          purpose: String(data.purpose || '').trim(), event: String(data.event || '').trim(),
          source: data.source === 'issued' ? 'issued' : 'available',
          ...(type === 'IN' ? { price, supplier: String(data.supplier || '').trim(), invoice: String(data.invoice || '').trim(),
            expiryDate: item.expiryDate } : {})
        });
        if (type === 'IN') item.purchaseDate = [item.purchaseDate || data.date, data.date].sort().at(-1);
        const after = getBalance(state.transactions, item.id);
        const action = type === 'IN' ? 'Stock IN' : ['ISSUE', 'CONSUMPTION'].includes(type) ? 'Stock OUT' :
          type === 'RETURN' ? 'Returned' : type === 'DAMAGE' ? 'Damaged' : type === 'MISSING' ? 'Missing' : 'Wastage';
        audit(state, admin, action, item, JSON.stringify(before), JSON.stringify(after), data.reason || data.remarks || data.purpose || '');
        return t;
      }, actor);
    },
    consolidateKitchen(actor) {
      const state = read();
      if (state.kitchenConsolidation) return { state };
      return write((next, admin) => consolidateKitchen(next, admin), actor);
    },
    recordDepartmentUsage(data, actor) {
      return write((state, admin) => addUsage(state, admin, data), actor);
    },
    updateDepartmentUsage(id, data, reason, actor) {
      return write((state, admin) => {
        const events = voidUsage(state, admin, id, reason);
        const replacement = addUsage(state, admin, data, events);
        events.forEach(event => validateTimeline(state.transactions, event.itemId));
        const original = state.departmentUsageRecords.find(r => r.id === id);
        if (original) original.replacedBy = replacement.id;
        const item = state.items.find(i => i.id === replacement.itemId);
        audit(state, admin, 'Updated', departmentAuditItem(item, replacement.department),
          JSON.stringify({ id, events: events.map(t => ({ id: t.id, type: t.type, quantity: t.quantity, date: t.date })) }),
          JSON.stringify(replacement), String(reason).trim());
        return replacement;
      }, actor);
    },
    deleteDepartmentUsage(id, reason, actor) {
      return write((state, admin) => {
        const events = voidUsage(state, admin, id, reason);
        events.forEach(event => validateTimeline(state.transactions, event.itemId));
        const event = events[0];
        const item = state.items.find(i => i.id === event.itemId);
        audit(state, admin, 'Deleted', departmentAuditItem(item, event.kitchenDepartment),
          JSON.stringify({ id, events: events.map(t => ({ id: t.id, type: t.type, quantity: t.quantity, date: t.date })) }),
          JSON.stringify({ status: 'Voided', usedQuantity: 0, wastedQuantity: 0 }), String(reason).trim());
      }, actor);
    },
    saveCount(input, finalize, actor) {
      return write((state, admin) => {
        const { kind, period, category } = input;
        required((kind === 'monthly' && category === 'Banquet' && /^\d{4}-\d{2}$/.test(period) && isDate(period + '-01')) ||
          (kind === 'daily' && ['Cold Items', 'Kirana Items'].includes(category) && isDate(period)), 'Select a valid count period and category.');
        const [start, end] = countRange(kind, period);
        required(isDate(start) && start <= today(), 'Counts cannot be created for a future period.');
        const key = countKey(kind, period, category);
        required(!state.counts.some(c => c.key === key), 'This stock count is already finalized.');
        const cutoff = end < today() ? end : today();
        const later = state.counts.some(c => c.category === category && (c.cutoff || countRange(c.kind, c.period)[1]) >= start);
        required(!later, 'A later count has already been finalized. This period is locked.');
        const rows = buildCountRows(state, kind, period, category);
        required(rows.length > 0, 'There are no items to count in this period.');
        const entries = {};
        for (const row of rows) {
          const entry = input.entries?.[row.itemId] || {};
          const raw = entry.actual;
          const actual = raw === '' || raw == null ? null : numeric(raw, 'Physical stock', true);
          if (finalize) required(actual != null, `Enter physical stock for ${row.name}.`);
          if (actual != null) required(actual >= row.issued, `Physical stock for ${row.name} must include its issued quantity.`);
          entries[row.itemId] = { actual, remarks: String(entry.remarks || '').trim() };
        }
        if (!finalize) {
          state.drafts[key] = { key, kind, period, category, entries, countedBy: admin.name, savedAt: clock().toISOString() };
          audit(state, admin, 'Updated', { name: `${kind === 'monthly' ? 'Monthly' : 'Daily'} stock draft`,
            department: category === 'Banquet' ? 'Banquet' : 'Kitchen', category }, '', period, 'Count draft saved');
          return;
        }
        const snapshots = rows.map(row => {
          const { actual, remarks } = entries[row.itemId];
          const difference = round(actual - row.expected);
          if (difference !== 0) {
            const item = activeItem(state, row.itemId);
            const before = getBalance(state.transactions, item.id);
            addTransaction(state, admin, item, 'ADJUSTMENT', difference, { date: cutoff, remarks: remarks || 'Physical count adjustment', countKey: key });
            audit(state, admin, 'Updated', item, JSON.stringify(before), JSON.stringify(getBalance(state.transactions, item.id)),
              `Physical count adjustment · ${period}${remarks ? ' · ' + remarks : ''}`);
          }
          return { ...row, actual, difference, remarks };
        });
        state.counts.push({ key, kind, period, category, rows: snapshots, countedBy: admin.name,
          finalizedBy: admin.name, adminId: admin.id, finalizedAt: clock().toISOString(), cutoff, status: 'Finalized' });
        delete state.drafts[key];
        audit(state, admin, 'Finalized', { name: `${kind === 'monthly' ? 'Monthly banquet' : 'Daily ' + category} count`,
          department: category === 'Banquet' ? 'Banquet' : 'Kitchen', category }, '', period, 'Physical count finalized');
      }, actor);
    },

  };
}
export const mockService = typeof window !== 'undefined' ? createMockService(window.localStorage) : null;
