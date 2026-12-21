import test from 'node:test';
import admins from '../src/data/admins.json' with { type: 'json' };
import assert from 'node:assert/strict';
import { createMockService, STORAGE_KEY } from '../src/services/mockService.js';
import { createSeed } from '../src/services/seed.js';
import { getBalance, validateTimeline, buildCountRows, countKey, isLowStock, stockStatus, expiryStatus } from '../src/services/ledger.js';
import { REPORTS, reportRows, reportColumns } from '../src/services/reports.js';
import { quantitiesByUnit, departmentUsageRows } from '../src/services/departmentLedger.js';
import { todayIST, addMonths, formatDate, timeIST } from '../src/utils/dates.js';

const admin = { id: 'ADM-001' };
const second = { id: 'ADM-002' };
const fixed = new Date('2026-12-18T09:00:00Z');
function setup() {
  const memory = new Map();
  let now = new Date(fixed);
  const storage = { getItem: k => memory.get(k) ?? null, setItem: (k,v) => memory.set(k,v) };
  const service = createMockService(storage, () => now);
  return { service, storage, setNow: v => { now = new Date(v); } };
}
function countInput(state, kind, period, category) {
  return { kind, period, category, entries: Object.fromEntries(buildCountRows(state,kind,period,category)
    .map(r => [r.itemId,{ actual: r.expected, remarks: '' }])) };
}

test('sample inventory has valid timelines, categories and completed history', () => {
  const state = createSeed(fixed);
  assert.deepEqual([...new Set(state.items.map(i => i.category))].sort(), ['Banquet','Cold Items','Kirana Items']);
  for (const item of state.items) {
    const balance = validateTimeline(state.transactions,item.id);
    assert.ok(balance.available >= 0 && balance.issued >= 0);
    assert.equal(balance.available, balance.owned - balance.issued);
  }
  assert.ok(state.counts.some(c => c.kind === 'monthly'));
  assert.ok(state.counts.some(c => c.kind === 'daily'));
  assert.ok(state.logs.every(l => ['ADM-001','ADM-002'].includes(l.adminId)));
});

test('purchases, consumption and losses use one persistent ledger with actor audit', () => {
  const { service, storage } = setup();
  const item = service.addItem({ name: 'Test Flour', category: 'Kirana Items', unit: 'Kilogram', minStock: 2,
    initialQuantity: 10, date: '2026-12-18' }, admin).result;
  service.movement({ itemId: item.id, type: 'IN', date: '2026-12-18', quantity: 2.5, supplier: 'Demo supplier' }, second);
  service.recordDepartmentUsage({ itemId: item.id, department: 'Tandoor', date: '2026-12-18',
    usageTime: '12:00', usedQuantity: 3.25, wastedQuantity: 0.25, reason: 'Spillage', submissionId: 'stock-test' }, second);
  const state = createMockService(storage, () => fixed).read();
  assert.equal(getBalance(state.transactions,item.id).available, 9);
  assert.equal(state.logs.at(-1).adminId,'ADM-002');
  assert.equal(state.logs.at(-1).action,'Wastage recorded');
  assert.ok(storage.getItem(STORAGE_KEY));
  assert.throws(() => service.recordDepartmentUsage({ itemId: item.id, department: 'Tandoor', date: '2026-12-18', usageTime: '12:00', usedQuantity: 10, submissionId: 'too-much' },admin), /exceed/);
  assert.throws(() => service.movement({ itemId: item.id, type:'IN',date:'2026-12-18',quantity:-1 },admin), /greater than zero/);
  assert.throws(() => service.movement({ itemId: item.id, type:'IN',date:'2026-12-18',quantity:1 },{id:'other'}), /authorized/);
});

test('kitchen opening stock is recorded once and optional alerts can be set or cleared', () => {
  for (const category of ['Cold Items', 'Kirana Items']) {
    const { service, storage } = setup();
    const data = { name: 'Test Kitchen Item', category, unit: 'Kilogram', initialQuantity: '4.5', minStock: '' };
    const item = service.addItem(data, admin).result;
    let state = createMockService(storage, () => fixed).read();
    assert.equal(item.minStock, null);
    assert.equal(getBalance(state.transactions, item.id).available, 4.5);
    assert.equal(state.transactions.filter(t => t.itemId === item.id && t.type === 'IN').length, 1);
    assert.throws(() => service.addItem(data, admin), /already exists/);
    assert.equal(isLowStock(0, item.minStock), false);
    assert.equal(stockStatus(1, item.minStock), 'In stock');
    service.editItem(item.id, { ...item, minStock: '4.5' }, second);
    state = service.read();
    const updated = state.items.find(i => i.id === item.id);
    assert.equal(isLowStock(4.5, updated.minStock), true);
    assert.equal(stockStatus(4.5, updated.minStock), 'Low stock');
    assert.equal(isLowStock(4.501, updated.minStock), false);
    service.editItem(item.id, { ...updated, minStock: '' }, admin);
    state = service.read();
    assert.equal(state.items.find(i => i.id === item.id).minStock, null);
    assert.equal(state.transactions.filter(t => t.itemId === item.id).length, 1);
    assert.equal(getBalance(state.transactions, item.id).available, 4.5);
    assert.throws(() => service.addItem({ ...data, name: 'Negative opening', initialQuantity: -1 }, admin), /zero or greater/);
    assert.throws(() => service.addItem({ ...data, name: 'Negative alert', minStock: -1 }, admin), /zero or greater/);
    const zero = service.addItem({ ...data, name: 'Zero opening', initialQuantity: 0, minStock: 0 }, admin).result;
    assert.equal(service.read().transactions.filter(t => t.itemId === zero.id).length, 0);
    assert.equal(isLowStock(0, zero.minStock), true);
  }
});

test('banquet issues and returns preserve owned stock; issued losses reduce both balances', () => {
  const { service } = setup();
  const item = service.addItem({ name:'Test Chairs', category:'Banquet', minStock:1, initialQuantity:20 },admin).result;
  service.movement({ itemId:item.id,type:'ISSUE',date:'2026-12-18',quantity:12,purpose:'Reception',event:'Reception' },admin);
  let balance = getBalance(service.read().transactions,item.id);
  assert.deepEqual(balance,{owned:20,issued:12,available:8});
  assert.throws(() => service.movement({itemId:item.id,type:'ISSUE',date:'2026-12-18',quantity:9,purpose:'Event',event:'Event'},admin), /exceeds/);
  service.movement({itemId:item.id,type:'RETURN',date:'2026-12-18',quantity:4},second);
  service.movement({itemId:item.id,type:'MISSING',source:'issued',date:'2026-12-18',quantity:2,reason:'Missing at event'},second);
  balance = getBalance(service.read().transactions,item.id);
  assert.deepEqual(balance,{owned:18,issued:6,available:12});
  assert.throws(() => service.movement({itemId:item.id,type:'RETURN',date:'2026-12-18',quantity:7},admin), /exceeds/);
  assert.throws(() => service.movement({itemId:item.id,type:'CONSUMPTION',date:'2026-12-18',quantity:1,purpose:'Event'},admin), /issued and returned/);
});

test('cold purchases with different expiry dates create separate batches', () => {
  const { service } = setup();
  const item = service.addItem({name:'Demo Yogurt',category:'Cold Items',brand:'Demo',unit:'Litre',minStock:2,
    initialQuantity:3,expiryDate:'2026-12-22'},admin).result;
  service.movement({itemId:item.id,type:'IN',date:'2026-12-18',quantity:4,expiryDate:'2026-12-28'},second);
  service.movement({itemId:item.id,type:'IN',date:'2026-12-18',quantity:2,expiryDate:'2026-12-28'},second);
  const state = service.read();
  const batches = state.items.filter(i => i.name === 'Demo Yogurt');
  assert.equal(batches.length,2);
  assert.equal(getBalance(state.transactions,item.id).available,3);
  assert.equal(getBalance(state.transactions,batches.find(i => i.expiryDate === '2026-12-28').id).available,6);
});

test('soft deletion requires zero balance and a reason and retains history', () => {
  const { service } = setup();
  const item = service.addItem({name:'Test Box',category:'Kirana Items',unit:'Box',minStock:0,initialQuantity:2},admin).result;
  assert.throws(() => service.deleteItem(item.id,'No longer used',admin), /Resolve/);
  service.recordDepartmentUsage({itemId:item.id,department:'Pantry',date:'2026-12-18',usageTime:'12:00',
    usedQuantity:2,submissionId:'delete-test'},admin);
  assert.throws(() => service.deleteItem(item.id,'',admin), /reason/);
  service.deleteItem(item.id,'No longer used',second);
  const state = service.read();
  const archived = state.items.find(i => i.id === item.id);
  assert.ok(archived.deletedAt);
  assert.equal(archived.deletedById,'ADM-002');
  assert.ok(state.transactions.some(t => t.itemId === item.id));
  assert.equal(state.logs.at(-1).action,'Deleted');
});

test('daily draft, finalization, adjustment and next-day carry forward remain traceable', () => {
  const { service, setNow } = setup();
  const input = countInput(service.read(),'daily','2026-12-18','Kirana Items');
  const first = Object.keys(input.entries)[0];
  input.entries[first].actual -= 1.25;
  service.saveCount({ ...input, entries: { [first]: input.entries[first] } },false,admin);
  assert.ok(service.read().drafts[countKey('daily','2026-12-18','Kirana Items')]);
  assert.throws(() => service.saveCount({ ...input, entries:{} },true,admin), /Enter physical stock/);
  service.saveCount(input,true,second);
  const state = service.read();
  const record = state.counts.find(c => c.key === countKey('daily','2026-12-18','Kirana Items'));
  assert.equal(record.finalizedBy,admins[1].name);
  assert.equal(record.rows.find(r => r.itemId === first).difference,-1.25);
  assert.equal(state.transactions.filter(t => t.type === 'ADJUSTMENT' && t.countKey === record.key).length,1);
  assert.throws(() => service.saveCount(input,true,admin), /already finalized/);
  assert.throws(() => service.movement({itemId:first,type:'IN',date:'2026-12-18',quantity:1},admin), /finalized/);
  setNow('2026-12-19T09:00:00Z');
  const tomorrow = buildCountRows(service.read(),'daily','2026-12-19','Kirana Items').find(r => r.itemId === first);
  assert.equal(tomorrow.opening,record.rows.find(r => r.itemId === first).actual);
  service.movement({itemId:first,type:'IN',date:'2026-12-19',quantity:1},admin);
});

test('monthly count includes issued stock, locks finalization and carries forward', () => {
  const { service, setNow } = setup();
  const input = countInput(service.read(),'monthly','2026-12','Banquet');
  const first = Object.keys(input.entries)[0];
  const row = buildCountRows(service.read(),'monthly','2026-12','Banquet').find(r => r.itemId === first);
  assert.ok(row.issued > 0);
  input.entries[first].actual = row.issued - 1;
  assert.throws(() => service.saveCount(input,true,admin), /include its issued quantity/);
  input.entries[first].actual = row.expected - 2;
  service.saveCount(input,true,admin);
  const record = service.read().counts.find(c => c.key === countKey('monthly','2026-12','Banquet'));
  assert.equal(record.rows.find(r => r.itemId === first).difference,-2);
  assert.throws(() => service.saveCount(input,true,second), /already finalized/);
  setNow('2027-01-01T09:00:00Z');
  const next = buildCountRows(service.read(),'monthly','2027-01','Banquet').find(r => r.itemId === first);
  assert.equal(next.opening,record.rows.find(r => r.itemId === first).actual);
});

test('report filters and compatible-unit totals use ledger data', () => {
  const { service } = setup();
  const state = service.read();
  const filters = { month:'2026-11',from:'2026-12-12',to:'2026-12-18',department:'All departments',category:'All categories',admin:'All admins' };
  for (const def of REPORTS) {
    const rows = reportRows(state,def,filters);
    assert.ok(Array.isArray(rows));
    assert.ok(reportColumns(def).length > 0);
  }
  const monthly = reportRows(state,REPORTS[0],filters);
  assert.equal(monthly.length,12);
  assert.deepEqual(quantitiesByUnit([{quantity:1000,unit:'Gram'},{quantity:2,unit:'Kilogram'},{quantity:1,unit:'Litre'}]),{Kilogram:3,Litre:1});
  const usage = departmentUsageRows(state).filter(r => r.date === '2026-12-18');
  assert.ok(quantitiesByUnit(usage,'usedQuantity').Kilogram > 0);
  assert.equal(stockStatus(0,5),'Out of stock');
  assert.equal(expiryStatus({expiryDate:'2026-12-17'},'2026-12-18'),'Expired');
});

test('dates and currency conventions use Indian time', () => {
  assert.equal(todayIST(new Date('2026-12-18T20:00:00Z')),'2026-12-19');
  assert.equal(formatDate('2026-12-18T20:00:00Z'),'19/12/2026');
  assert.match(timeIST('2026-12-18T20:00:00Z'),/1:30 AM/);
  assert.equal(addMonths('2026-01',-1),'2025-12');
});

test('clearing a cold expiry creates a distinct undated batch', () => {
  const { service } = setup();
  const item = service.addItem({name:'Demo Cream',category:'Cold Items',brand:'Demo',unit:'Litre',
    minStock:1,initialQuantity:2,expiryDate:'2026-12-22'},admin).result;
  service.movement({itemId:item.id,type:'IN',date:'2026-12-18',quantity:3,expiryDate:''},second);
  const state = service.read();
  const batches = state.items.filter(i => i.name === 'Demo Cream');
  assert.equal(batches.length,2);
  assert.equal(getBalance(state.transactions,batches.find(i => !i.expiryDate).id).available,3);
});

test('invalid monthly periods and future movements are rejected', () => {
  const { service } = setup();
  assert.throws(() => service.saveCount({kind:'monthly',period:'2026-13',category:'Banquet',entries:{}},true,admin), /valid count period/);
  assert.throws(() => service.movement({itemId:'B-001',type:'IN',date:'2026-12-19',quantity:1},admin), /not in the future/);
});

test('compatible unit totals preserve fractional grams and millilitres', () => {
  assert.deepEqual(quantitiesByUnit([{quantity:0.5,unit:'Gram'},{quantity:0.001,unit:'Gram'},
    {quantity:0.25,unit:'Millilitre'}]), {Kilogram:0.000501,Litre:0.00025});
});
