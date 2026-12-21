import React, { useMemo, useState } from 'react';
import { Check, Clock3 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useInventory } from '../../context/InventoryContext.jsx';
import { KITCHEN_DEPARTMENTS, KITCHEN_CATEGORIES, WASTAGE_REASONS } from '../../services/departmentLedger.js';
import { getBalance } from '../../services/ledger.js';
import { todayIST, timeValueIST, quantityLabel, round } from '../../utils/dates.js';
import { Button, ErrorMessage, Field, Select } from '../common/UI.jsx';
import DateInput from '../forms/DateInput.jsx';

const reference = () => globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
function TimePicker({ value, onChange, id }) {
  const [h,m] = (value || '00:00').split(':').map(Number);
  const change = (hour, minute, period) => onChange(String(hour % 12 + (period === 'PM' ? 12 : 0)).padStart(2,'0') + ':' + String(minute).padStart(2,'0'));
  const hour = h % 12 || 12, period = h < 12 ? 'AM' : 'PM';
  return <div className="usage-time-picker" id={id} role="group" aria-label="Actual usage time">
    <Select aria-label="Usage hour" value={hour} onChange={e => change(+e.target.value,m,period)}>
      {Array.from({length:12},(_,i) => <option key={i+1} value={i+1}>{i+1}</option>)}</Select>
    <Select aria-label="Usage minute" value={m} onChange={e => change(hour,+e.target.value,period)}>
      {Array.from({length:60},(_,i) => <option key={i} value={i}>{String(i).padStart(2,'0')}</option>)}</Select>
    <Select aria-label="Usage period" value={period} onChange={e => change(hour,m,e.target.value)}>
      <option>AM</option><option>PM</option></Select>
  </div>;
}
export default function DepartmentUsageForm({ initial, department, itemId, onComplete, onCancel }) {
  const { state, run } = useInventory();
  const { admin } = useAuth();
  const suggestedItem = state.items.find(i => i.id === (initial?.itemId || itemId) && !i.deletedAt && KITCHEN_CATEGORIES.includes(i.category));
  const [form,setForm] = useState(() => ({
    date: initial?.date || todayIST(), usageTime: initial?.usageTime || timeValueIST(),
    department: KITCHEN_DEPARTMENTS.includes(initial?.department) ? initial.department :
      (KITCHEN_DEPARTMENTS.includes(department) ? department : KITCHEN_DEPARTMENTS[0]),
    category: initial?.category || suggestedItem?.category || 'Kirana Items',
    itemId: initial?.itemId || suggestedItem?.id || '', usedQuantity: initial?.usedQuantity ? String(initial.usedQuantity) : '',
    wastedQuantity: initial?.wastedQuantity ? String(initial.wastedQuantity) : '', reason: initial?.reason || '',
    remarks: initial?.remarks || '', correctionReason: '', submissionId: reference()
  }));
  const [error,setError] = useState('');
  const set = (key,value) => setForm(f => ({ ...f, [key]: value }));
  function available(id) {
    let q = getBalance(state.transactions,id,{ through: form.date || todayIST() }).available;
    if (initial && initial.itemId === id && initial.date <= form.date)
      q = round(q + Number(initial.usedQuantity || 0) + Number(initial.wastedQuantity || 0));
    return q;
  }
  const items = useMemo(() => state.items.filter(i => !i.deletedAt && i.category === form.category &&
    (getBalance(state.transactions,i.id,{ through: form.date || todayIST() }).available > 0 ||
      initial?.itemId === i.id || itemId === i.id))
    .sort((a,b) => a.name.localeCompare(b.name)),[state,form.category,form.date,initial,itemId]);
  const item = state.items.find(i => i.id === form.itemId);
  const stock = item ? available(item.id) : 0;
  const locked = state.counts.some(c => c.category === form.category && (c.cutoff || c.period) >= form.date);
  const beforeConsolidation = state.kitchenConsolidation && form.date < state.kitchenConsolidation.date;
  function submit(e) {
    e.preventDefault(); setError('');
    try {
      const used = Number(form.usedQuantity || 0), wasted = Number(form.wastedQuantity || 0);
      if (!item) throw new Error('Select an item.');
      if (used + wasted <= 0) throw new Error('Enter a used or wasted quantity.');
      if (round(used + wasted) > stock) throw new Error('Used and wasted quantities exceed available central stock.');
      const data = { ...form, usedQuantity: used, wastedQuantity: wasted };
      if (initial) run('updateDepartmentUsage',[initial.id,data,form.correctionReason],'Usage entry updated.');
      else run('recordDepartmentUsage',[data],'Stock usage recorded.');
      if (onComplete) onComplete();
      else setForm(f => ({ ...f, date: todayIST(), usageTime: timeValueIST(), usedQuantity: '', wastedQuantity: '', reason: '', remarks: '', submissionId: reference() }));
    } catch (err) { setError(err.message); }
  }
  return <form onSubmit={submit}>
    <div className="form-grid panel-form">
      <Field label="Usage date" required><DateInput required max={todayIST()} value={form.date} onChange={v => set('date',v)}/></Field>
      <Field label="Actual usage time (IST)" required><TimePicker value={form.usageTime} onChange={v => set('usageTime',v)}/></Field>
      <Field label="Department" required><Select value={form.department} onChange={e => set('department',e.target.value)}>
        {KITCHEN_DEPARTMENTS.map(d => <option key={d}>{d}</option>)}</Select></Field>
      <Field label="Stock category" required><Select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value, itemId: '' }))}>
        {KITCHEN_CATEGORIES.map(c => <option key={c}>{c}</option>)}</Select></Field>
      <Field label="Item" required><Select required value={form.itemId} onChange={e => set('itemId',e.target.value)}>
        <option value="">Select an item</option>{items.map(i => <option key={i.id} value={i.id}>{i.name} · {i.id}</option>)}</Select></Field>
      <Field label="Available stock"><input className="control" disabled value={item ? quantityLabel(stock,item.unit) : 'Select an item first'}/></Field>
      <Field label="Used quantity"><input className="control" type="number" min="0" step="0.001" value={form.usedQuantity}
        onChange={e => set('usedQuantity',e.target.value)} placeholder="0"/></Field>
      <Field label="Wasted quantity"><input className="control" type="number" min="0" step="0.001" value={form.wastedQuantity}
        onChange={e => set('wastedQuantity',e.target.value)} placeholder="0"/></Field>
      <Field label="Unit"><input className="control" disabled value={item?.unit || '—'}/></Field>
      <Field label="Recorded by"><input className="control" disabled value={admin.name}/></Field>
      {(Number(form.wastedQuantity) > 0) && <Field label="Wastage reason" required><Select required value={form.reason} onChange={e => set('reason',e.target.value)}>
        <option value="">Select a reason</option>{WASTAGE_REASONS.map(r => <option key={r}>{r}</option>)}</Select></Field>}
      <Field label="Remarks" required={Number(form.wastedQuantity) > 0 && form.reason === 'Other'} className="full-width">
        <textarea className="control" maxLength={500} required={Number(form.wastedQuantity) > 0 && form.reason === 'Other'} value={form.remarks}
          onChange={e => set('remarks',e.target.value)} placeholder="Add a note (optional)"/></Field>
      {initial && <Field label="Correction reason" required className="full-width"><input className="control" required minLength={3}
        value={form.correctionReason} onChange={e => set('correctionReason',e.target.value)}/></Field>}
      <div className="full-width"><ErrorMessage>{locked ? 'This date is covered by a finalized count. Choose a later date.' : beforeConsolidation ? 'Earlier entries are read-only after kitchen consolidation.' : error}</ErrorMessage></div>
      <p className="field-hint full-width"><Clock3 size={14} className="inline mr-1"/>Usage time can be changed for a late entry. Creation time is recorded automatically.</p>
    </div>
    <div className="form-footer">{onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
      <Button type="submit" disabled={locked || beforeConsolidation}><Check size={17}/>{initial ? 'Save correction' : 'Record stock usage'}</Button></div>
  </form>;
}
