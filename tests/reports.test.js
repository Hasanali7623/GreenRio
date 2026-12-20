import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockService } from '../src/services/mockService.js';
import { getBalance } from '../src/services/ledger.js';
import { REPORTS, reportRows, reportColumns } from '../src/services/reports.js';

test('reports reflect central deductions and filter department usage and waste', () => {
  const memory = new Map();
  const service = createMockService({
    getItem: key => memory.get(key) ?? null, setItem: (key,value) => memory.set(key,value)
  }, () => new Date('2026-12-18T09:00:00Z'));
  const admin = { id: 'ADM-001' }, other = { id: 'ADM-002' }, date = '2026-12-18';
  const item = service.addItem({ name: 'Report Test Rice', category: 'Kirana Items', unit: 'Kilogram',
    minStock: 1, initialQuantity: 10, date },admin).result;
  service.recordDepartmentUsage({ itemId: item.id, department: 'South Indian', date, usageTime: '12:15',
    submissionId: 'report-test', usedQuantity: 2, wastedQuantity: 0.5, reason: 'Spillage' },other);
  const state = service.read();
  assert.equal(REPORTS.length,4);
  assert.ok(REPORTS.every(def => reportColumns(def).length > 0));
  const rows = reportRows(state,REPORTS.find(r => r.source === 'daily'),{ date, item: item.name });
  assert.equal(rows.length,1);
  assert.deepEqual([rows[0].received,rows[0].used,rows[0].wasted,rows[0].closing],[10,2,0.5,7.5]);
  assert.equal(getBalance(state.transactions,item.id).available,7.5);
  for (const [source,quantity] of [['dept-daily',2],['dept-waste',0.5]]) {
    const report = REPORTS.find(r => r.source === source);
    const filtered = reportRows(state,report,{ date, kitchenDepartment: 'South Indian',
      category: 'Kirana Items', item: item.name, admin: 'Nisha Patel' });
    assert.equal(filtered.length,1);
    assert.equal(filtered[0].quantity,quantity);
    assert.equal(reportRows(state,report,{ date, kitchenDepartment: 'Punjabi', item: item.name }).length,0);
  }
});
