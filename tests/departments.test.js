import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockService, STORAGE_KEY } from '../src/services/mockService.js';
import { createSeed } from '../src/services/seed.js';
import { getBalance, validateTimeline, buildCountRows, stockAdjustments } from '../src/services/ledger.js';
import { KITCHEN_DEPARTMENTS, KITCHEN_CATEGORIES, departmentBalance, departmentCountRows,
  validateDepartmentTimeline, departmentUsageRows, centralUnitCost, quantitiesByUnit,
  isKitchenDepartment, displayKitchenHistory } from '../src/services/departmentLedger.js';

const first = { id: 'ADM-001' }, second = { id: 'ADM-002' };
const fixed = new Date('2026-12-18T09:00:00Z'), date = '2026-12-18';
function setup() {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key,value) => memory.set(key,value) };
  return { service: createMockService(storage,() => fixed), storage };
}
function legacyFixture() {
  const item = { id: 'K-00001', name: 'Legacy Rice', category: 'Kirana Items', department: 'Kitchen',
    unit: 'Kilogram', minStock: 1, brand: '', createdDate: '2026-12-17', deletedAt: '' };
  const day = '2026-12-17';
  const central = [
    { id: 'TXN-00001', itemId: item.id, type: 'OPENING', quantity: 10, date: day, price: 100, order: 1 },
    { id: 'TXN-00002', itemId: item.id, type: 'DEPT_ISSUE', quantity: 6, date: day, order: 2 },
    { id: 'TXN-00003', itemId: item.id, type: 'DEPT_RETURN', quantity: 1, date: day, order: 3 }
  ];
  const movements = [
    ['ISSUE',6],['USED',2],['WASTAGE',0.5],['RETURN',1]
  ].map(([type,quantity],i) => ({ id: 'DPT-0000' + (i+1), itemId: item.id, department: 'Legacy kitchen',
    type, quantity, date: day, order: i+1, adminId: first.id, adminName: 'Aarav Mehta',
    ...(type === 'USED' || type === 'WASTAGE' ? { usageId: 'USE-00001' } : {}) }));
  const state = { version: 1, items: [item], transactions: central, logs: [], counts: [], drafts: {}, settings: {},
    departmentTransactions: movements, departmentCounts: [], departmentDrafts: {},
    departmentUsageRecords: [{ id: 'USE-00001', itemId: item.id, department: 'Legacy kitchen', date: day,
      usedQuantity: 2, wastedQuantity: 0.5, reason: 'Spillage', adminId: first.id, adminName: 'Aarav Mehta',
      eventIds: ['DPT-00002','DPT-00003'] }] };
  state.departmentCounts.push({ key: 'department:Legacy kitchen:' + day, department: 'Legacy kitchen', date: day,
    rows: departmentCountRows(state,'Legacy kitchen',day), status: 'Finalized', finalizedBy: 'Aarav Mehta' });
  return state;
}

test('new demo has only central kitchen inventory and valid stock timelines', () => {
  const state = createSeed(fixed);
  assert.deepEqual(KITCHEN_DEPARTMENTS,['Punjabi','Pantry','Chinese','Tandoor','Chapati']);
  assert.deepEqual(KITCHEN_CATEGORIES,['Cold Items','Kirana Items']);
  assert.equal(state.departmentTransactions.length,0);
  assert.equal(state.departmentCounts.length,0);
  assert.deepEqual([...new Set(state.departmentUsageRecords.map(r => r.department))].sort(),[...KITCHEN_DEPARTMENTS].sort());
  assert.ok(KITCHEN_DEPARTMENTS.every(isKitchenDepartment));
  for (const item of state.items) validateTimeline(state.transactions,item.id);
  assert.ok(state.departmentUsageRecords.every(r => r.source === 'central'));
});

test('legacy stock is reconciled once without changing earlier transactions or counts', () => {
  const { service, storage } = setup();
  const legacy = legacyFixture();
  storage.setItem(STORAGE_KEY,JSON.stringify(legacy));
  assert.equal(getBalance(legacy.transactions,'K-00001').available,5);
  assert.equal(departmentBalance(legacy,'Legacy kitchen','K-00001'),2.5);
  service.consolidateKitchen(second);
  const state = service.read();
  assert.equal(getBalance(state.transactions,'K-00001').available,7.5);
  assert.equal(departmentBalance(state,'Legacy kitchen','K-00001'),0);
  assert.deepEqual(state.transactions.slice(0,3),legacy.transactions);
  assert.deepEqual(state.departmentTransactions.slice(0,4),legacy.departmentTransactions);
  assert.deepEqual(state.departmentCounts,legacy.departmentCounts);
  assert.deepEqual(state.departmentUsageRecords,legacy.departmentUsageRecords);
  assert.equal(state.logs.at(-1).adminId,second.id);
  assert.equal(state.logs.at(-1).kitchenDepartment,'Legacy kitchen');
  const row = buildCountRows(state,'daily',date,'Kirana Items')[0];
  assert.deepEqual([row.opening,row.reconciled,row.expected,stockAdjustments(row)],[5,2.5,7.5,2.5]);
  const saved = storage.getItem(STORAGE_KEY);
  service.consolidateKitchen(first);
  assert.equal(storage.getItem(STORAGE_KEY),saved);
  assert.throws(() => service.deleteDepartmentUsage('USE-00001','Wrong entry',first),/read-only/);
  assert.throws(() => service.recordDepartmentUsage({ itemId: 'K-00001', department: 'Legacy kitchen',
    date: '2026-12-17', usageTime: '12:00', usedQuantity: 1, submissionId: 'old' },first),/valid kitchen department/);
  assert.equal(departmentUsageRows(state).length,0);
  assert.equal(isKitchenDepartment('Legacy kitchen'),false);
  assert.equal(departmentUsageRows(state).length,0);
  assert.equal(displayKitchenHistory(state.logs.at(-1)).kitchenDepartment,'');
  service.recordDepartmentUsage({ itemId: 'K-00001', department: 'Pantry', date, usageTime: '12:00',
    usedQuantity: 2, wastedQuantity: 0.5, reason: 'Spillage', submissionId: 'new' },first);
  assert.equal(getBalance(service.read().transactions,'K-00001').available,5);
});

test('unconfigured central usage stays read-only and is never reassigned', () => {
  const { service, storage } = setup();
  const item = service.addItem({ name: 'Archived usage rice', category: 'Kirana Items', unit: 'Kilogram',
    minStock: 0, initialQuantity: 10 },first).result;
  const data = { itemId: item.id, department: 'Tandoor', date, usageTime: '12:00',
    usedQuantity: 2, submissionId: 'archive-fixture' };
  const record = service.recordDepartmentUsage(data,first).result;
  const fixture = service.read();
  fixture.departmentUsageRecords.find(r => r.id === record.id).department = 'Legacy kitchen';
  fixture.transactions.filter(t => t.usageId === record.id).forEach(t => { t.kitchenDepartment = 'Legacy kitchen'; });
  storage.setItem(STORAGE_KEY,JSON.stringify(fixture));
  const original = storage.getItem(STORAGE_KEY);
  assert.throws(() => service.recordDepartmentUsage({ ...data, department: 'Legacy kitchen', submissionId: 'new' },first),/valid kitchen department/);
  assert.throws(() => service.updateDepartmentUsage(record.id,{ ...data, submissionId: 'correction' },'Correction',first),/read-only/);
  assert.throws(() => service.deleteDepartmentUsage(record.id,'Correction',first),/read-only/);
  assert.equal(storage.getItem(STORAGE_KEY),original);
  assert.equal(departmentUsageRows(service.read()).some(r => r.id === record.id),false);
  assert.equal(service.read().departmentUsageRecords.find(r => r.id === record.id).department,'Legacy kitchen');
});

test('stored department migration hides unconfigured usage without changing stock or audit history', () => {
  const { service, storage } = setup();
  const fixture = createSeed(fixed);
  const sample = fixture.departmentUsageRecords.at(-1);
  const real = fixture.departmentUsageRecords.at(-2);
  for (const record of [sample, real]) {
    record.department = 'Legacy kitchen';
    fixture.transactions.filter(t => record.eventIds.includes(t.id)).forEach(t => { t.kitchenDepartment = 'Legacy kitchen'; });
  }
  real.submissionId = 'manual-entry';
  fixture.kitchenDepartments = [...KITCHEN_DEPARTMENTS, 'Legacy kitchen'];
  fixture.settings.kitchenDepartments = ['Legacy kitchen'];
  fixture.logs.push({ id: 'ACT-99999', department: 'Kitchen', kitchenDepartment: 'Legacy kitchen',
    action: 'Consumption recorded', previous: '5', updated: '4', remarks: 'Legacy kitchen usage', at: fixed.toISOString() });
  fixture.departmentCounts.push({ key: 'old-count', department: 'Legacy kitchen', date, rows: [] });
  fixture.departmentDrafts.old = { key: 'old-draft', department: 'Legacy kitchen', date };
  const original = structuredClone(fixture);
  storage.setItem(STORAGE_KEY, JSON.stringify(fixture));
  const migrated = service.read();
  assert.deepEqual(migrated.kitchenDepartments, KITCHEN_DEPARTMENTS);
  assert.deepEqual(migrated.settings.kitchenDepartments, KITCHEN_DEPARTMENTS);
  assert.deepEqual(migrated.retainedKitchenUsageRecords, [sample]);
  assert.ok(!migrated.departmentUsageRecords.some(r => r.id === sample.id));
  assert.deepEqual(migrated.departmentUsageRecords.find(r => r.id === real.id), real);
  for (const key of ['transactions','logs','counts','departmentTransactions','departmentCounts','departmentDrafts'])
    assert.deepEqual(migrated[key], original[key]);
  for (const item of original.items)
    assert.deepEqual(getBalance(migrated.transactions,item.id),getBalance(original.transactions,item.id));
  assert.ok(departmentUsageRows(migrated).every(r => isKitchenDepartment(r.department)));
  const displayed = displayKitchenHistory(migrated.logs.at(-1));
  assert.equal(displayed.kitchenDepartment, '');
  assert.equal(displayed.previous, '5');
  assert.ok(!JSON.stringify(displayed).includes('Legacy kitchen'));
  const saved = storage.getItem(STORAGE_KEY);
  service.read();
  assert.equal(storage.getItem(STORAGE_KEY), saved);
  const next = service.recordDepartmentUsage({ itemId: 'K-001', department: 'Pantry', date,
    usageTime: '12:00', usedQuantity: 1, submissionId: 'after-migration' }, first).result;
  assert.notEqual(next.id, sample.id);
});

test('unreadable saved history is never replaced with sample data', () => {
  const { service, storage } = setup();
  for (const raw of ['{broken', JSON.stringify({ version: 1, items: [], transactions: [], logs: [], counts: [],
    drafts: {}, settings: {}, departmentTransactions: { unexpected: true } })]) {
    storage.setItem(STORAGE_KEY, raw);
    assert.throws(() => service.read(), /left untouched/);
    assert.equal(storage.getItem(STORAGE_KEY), raw);
  }
});

test('invalid legacy balances fail atomically and leave the original data intact', () => {
  const { service, storage } = setup();
  const legacy = legacyFixture();
  legacy.departmentTransactions[1].quantity = 100;
  storage.setItem(STORAGE_KEY,JSON.stringify(legacy));
  const original = storage.getItem(STORAGE_KEY);
  assert.throws(() => service.consolidateKitchen(first),/exceeds/);
  assert.equal(storage.getItem(STORAGE_KEY),original);
  assert.throws(() => service.consolidateKitchen({ id: 'ADM-003' }),/authorized/);
  assert.equal(storage.getItem(STORAGE_KEY),original);
});

test('multiple outstanding locations reconcile without losing or duplicating stock', () => {
  const { service, storage } = setup();
  const legacy = legacyFixture();
  legacy.transactions.push({ id: 'TXN-00004', itemId: 'K-00001', type: 'DEPT_ISSUE', quantity: 1.25,
    date: '2026-12-17', order: 4 });
  legacy.departmentTransactions.push({ id: 'DPT-00005', itemId: 'K-00001', department: 'Chinese',
    type: 'ISSUE', quantity: 1.25, date: '2026-12-17', order: 5 });
  storage.setItem(STORAGE_KEY,JSON.stringify(legacy));
  service.consolidateKitchen(first);
  const state = service.read();
  assert.equal(getBalance(state.transactions,'K-00001').available,7.5);
  for (const department of KITCHEN_DEPARTMENTS) {
    assert.equal(departmentBalance(state,department,'K-00001'),0);
    validateDepartmentTimeline(state,department,'K-00001');
  }
  assert.equal(state.transactions.filter(t => t.reconciliationId).length,2);
});

test('expired batches can be wasted but cannot be used', () => {
  const { service, storage } = setup();
  const item = service.addItem({ name: 'Test Cold Batch', category: 'Cold Items', brand: 'Demo',
    unit: 'Litre', minStock: 0, expiryDate: '2026-12-18', initialQuantity: 5 },first).result;
  const tomorrow = createMockService(storage,() => new Date('2026-12-19T09:00:00Z'));
  const data = { itemId: item.id, department: 'Pantry', date: '2026-12-19', usageTime: '12:00', submissionId: 'cold', usedQuantity: 1 };
  assert.throws(() => tomorrow.recordDepartmentUsage(data,first),/Expired/);
  tomorrow.recordDepartmentUsage({ ...data, usedQuantity: 0, wastedQuantity: 1, reason: 'Expired item' },second);
  assert.equal(getBalance(tomorrow.read().transactions,item.id).available,4);
});

test('weighted costs and compatible unit totals remain available', () => {
  const { service } = setup();
  const item = service.addItem({ name: 'Cost Test Rice', category: 'Kirana Items', unit: 'Kilogram',
    minStock: 0, initialQuantity: 10, initialPrice: 100 },first).result;
  service.movement({ itemId: item.id, type: 'IN', date, quantity: 10, price: 200 },first);
  assert.equal(centralUnitCost(service.read(),item.id,date),150);
  assert.deepEqual(quantitiesByUnit([{ quantity: 1000, unit: 'Gram' },{ quantity: 2, unit: 'Kilogram' },
    { quantity: 250, unit: 'Millilitre' },{ quantity: 4, unit: 'Bottle' }]),{ Kilogram: 3, Litre: 0.25, Bottle: 4 });
});
