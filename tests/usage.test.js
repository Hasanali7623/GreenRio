import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockService, STORAGE_KEY } from '../src/services/mockService.js';
import { getBalance, buildCountRows } from '../src/services/ledger.js';
import { departmentUsageRows, usageEntryTimeLabel } from '../src/services/departmentLedger.js';
import { reportRows, REPORTS } from '../src/services/reports.js';
import { timeValueIST, usageTimeLabel } from '../src/utils/dates.js';

const admin = { id: 'ADM-001' }, other = { id: 'ADM-002' };
const date = '2026-12-18';
function setup() {
  const memory = new Map();
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k,v) => memory.set(k,v) };
  const service = createMockService(storage,() => new Date('2026-12-18T09:00:00Z'));
  const item = service.addItem({ name: 'Usage Test Rice', category: 'Kirana Items', unit: 'Kilogram',
    minStock: 0, initialQuantity: 10, initialPrice: 100 },admin).result;
  const data = { date, usageTime: '12:15', department: 'South Indian', itemId: item.id,
    usedQuantity: 2.25, wastedQuantity: 0.25, reason: 'Spillage', remarks: 'Lunch', submissionId: 'test-1' };
  return { service, storage, item, data };
}
test('usage and wastage deduct central stock once and preserve actual and creation times', () => {
  const { service,item,data } = setup();
  const record = service.recordDepartmentUsage(data,other).result;
  const state = service.read();
  assert.equal(record.createdAt,'2026-12-18T09:00:00.000Z');
  assert.equal(record.usageTime,'12:15');
  assert.equal(record.adminId,'ADM-002');
  assert.equal(record.eventIds.length,2);
  assert.equal(getBalance(state.transactions,item.id).available,7.5);
  assert.equal(state.transactions.find(t => t.id === record.eventIds[1]).estimatedCost,25);
  assert.equal(state.departmentTransactions.length,0);
  assert.ok(state.logs.slice(-2).every(l => l.adminId === 'ADM-002' && l.kitchenDepartment === 'South Indian'));
  const row = buildCountRows(state,'daily',date,'Kirana Items').find(r => r.itemId === item.id);
  assert.deepEqual([row.incoming,row.consumption,row.wastage,row.expected],[10,2.25,0.25,7.5]);
  const report = REPORTS.find(r => r.source === 'dept-waste');
  assert.equal(reportRows(state,report,{ date, item: item.name })[0].quantity,0.25);
  assert.equal(timeValueIST(new Date('2026-12-18T09:00:00Z')),'14:30');
  assert.equal(usageTimeLabel('00:05'),'12:05 AM');
  assert.equal(usageTimeLabel('12:15'),'12:15 PM');
});
test('retries, invalid quantities, future times and insufficient stock are atomic', () => {
  const { service, storage, data } = setup();
  service.recordDepartmentUsage(data,admin);
  const original = storage.getItem(STORAGE_KEY);
  assert.throws(() => service.recordDepartmentUsage(data,admin),/already been recorded/);
  assert.throws(() => service.recordDepartmentUsage({ ...data, submissionId: '2', usedQuantity: 7.4, wastedQuantity: 1 },admin),/exceed/);
  assert.throws(() => service.recordDepartmentUsage({ ...data, submissionId: '3', usageTime: '15:00' },admin),/future/);
  assert.throws(() => service.recordDepartmentUsage({ ...data, submissionId: '4', usedQuantity: -1 },admin),/zero or greater/);
  assert.throws(() => service.recordDepartmentUsage({ ...data, submissionId: '5', reason: '' },admin),/wastage reason/);
  assert.throws(() => service.recordDepartmentUsage({ ...data, submissionId: '6' },{ id: 'ADM-003' }),/authorized/);
  assert.equal(storage.getItem(STORAGE_KEY),original);
});
test('multiple entries sort by actual time; corrections and deletions retain the original records', () => {
  const { service,item,data } = setup();
  const first = service.recordDepartmentUsage(data,admin).result;
  const second = service.recordDepartmentUsage({ ...data, submissionId: 'test-2', usageTime: '11:00',
    usedQuantity: 0.5, wastedQuantity: 0 },other).result;
  assert.deepEqual(departmentUsageRows(service.read()).filter(r => r.itemId === item.id).map(r => r.id),[first.id,second.id]);
  const correction = service.updateDepartmentUsage(first.id,{ ...data, submissionId: 'correction-1',
    usedQuantity: 1, wastedQuantity: 0.5 },'Correct quantity',other).result;
  assert.equal(getBalance(service.read().transactions,item.id).available,8);
  assert.ok(service.read().departmentUsageRecords.find(r => r.id === first.id).voidedAt);
  service.deleteDepartmentUsage(correction.id,'Duplicate entry',admin);
  assert.equal(getBalance(service.read().transactions,item.id).available,9.5);
  assert.equal(service.read().logs.at(-1).action,'Deleted');
  assert.equal(service.read().logs.at(-1).adminId,'ADM-001');
});
test('finalized central counts lock usage and carry verified stock into tomorrow', () => {
  const { service,item,data,storage } = setup();
  service.recordDepartmentUsage(data,admin);
  const rows = buildCountRows(service.read(),'daily',date,'Kirana Items');
  const entries = Object.fromEntries(rows.map(r => [r.itemId,{ actual: r.expected - (r.itemId === item.id ? 0.5 : 0) }]));
  service.saveCount({ kind: 'daily', period: date, category: 'Kirana Items', entries },true,other);
  const saved = storage.getItem(STORAGE_KEY);
  assert.throws(() => service.recordDepartmentUsage({ ...data, submissionId: 'after-count' },admin),/finalized/);
  assert.throws(() => service.deleteDepartmentUsage(service.read().departmentUsageRecords.at(-1).id,'Wrong entry',admin),/finalized/);
  assert.equal(storage.getItem(STORAGE_KEY),saved);
  assert.equal(buildCountRows(service.read(),'daily','2026-12-19','Kirana Items').find(r => r.itemId === item.id).opening,7);
});
