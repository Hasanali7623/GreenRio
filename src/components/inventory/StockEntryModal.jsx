import React, { useState } from 'react';
import { useInventory } from '../../context/InventoryContext.jsx';
import { getBalance } from '../../services/ledger.js';
import { quantityLabel, todayIST } from '../../utils/dates.js';
import { Modal, Field, Select, Button, ErrorMessage } from '../common/UI.jsx';
import DateInput from '../forms/DateInput.jsx';

export default function StockEntryModal({ category, kind, item, onClose }) {
  const { state, run } = useInventory();
  const [form, setForm] = useState(() => ({ itemId: item?.id || '', date: todayIST(), quantity: '',
    type: kind === 'loss' ? 'DAMAGE' : kind === 'issue' ? 'ISSUE' : kind === 'return' ? 'RETURN' : 'IN',
    expiryDate: item?.expiryDate || '', source: 'available', reason: '', remarks: '', event: '' }));
  const [error, setError] = useState('');
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const selected = state.items.find(i => i.id === form.itemId);
  const balance = selected ? getBalance(state.transactions, selected.id, { through: form.date || todayIST() }) : null;
  const available = form.type === 'RETURN' || (kind === 'loss' && form.source === 'issued') ? balance?.issued : balance?.available;
  const title = { purchase: 'Record purchase', loss: 'Record damage or loss', issue: 'Issue banquet stock', return: 'Return banquet stock' }[kind];
  function submit(e) {
    e.preventDefault(); setError('');
    try {
      run('movement', [{ ...form, purpose: kind === 'issue' ? 'Banquet event' : '', expiryDate: category === 'Cold Items' && kind === 'purchase' ? form.expiryDate : undefined }],
        title + ' saved.');
      onClose();
    } catch (err) { setError(err.message); }
  }
  return <Modal title={title} subtitle={category} onClose={onClose}><form onSubmit={submit}>
    <div className="modal-body form-grid">
      <Field label="Date" required><DateInput required max={todayIST()} value={form.date} onChange={v => set('date',v)}/></Field>
      <Field label="Item" required><Select required value={form.itemId} onChange={e => {
        const next = state.items.find(i => i.id === e.target.value);
        setForm(f => ({ ...f, itemId: e.target.value, expiryDate: next?.expiryDate || '' }));
      }}><option value="">Select an item</option>{state.items.filter(i => i.category === category && !i.deletedAt)
        .map(i => <option key={i.id} value={i.id}>{i.name} · {i.id}</option>)}</Select></Field>
      {kind !== 'purchase' && <Field label={kind === 'return' ? 'Issued stock' : 'Available stock'}>
        <input className="control" disabled value={selected ? quantityLabel(available || 0,selected.unit) : '—'}/></Field>}
      <Field label="Quantity" required><input className="control" type="number" min="0.001" step="0.001"
        max={kind !== 'purchase' && selected ? available : undefined} required value={form.quantity} onChange={e => set('quantity',e.target.value)}/></Field>
      {selected && <Field label="Unit"><input className="control" disabled value={selected.unit}/></Field>}
      {category === 'Cold Items' && kind === 'purchase' && <Field label="Batch expiry date">
        <DateInput value={form.expiryDate} min={form.date} onChange={v => set('expiryDate',v)}/></Field>}
      {kind === 'loss' && <>
        <Field label="Loss type" required><Select value={form.type} onChange={e => set('type',e.target.value)}>
          {(category === 'Banquet' ? [['DAMAGE','Damaged'],['MISSING','Missing']] :
            [['DAMAGE','Damaged'],['MISSING','Missing'],['EXPIRED','Expired']]).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        {category === 'Banquet' && <Field label="Stock source"><Select value={form.source} onChange={e => set('source',e.target.value)}>
          <option value="available">Available stock</option><option value="issued">Issued stock</option></Select></Field>}
        <Field label="Reason" required className="full-width"><input className="control" required minLength={3} maxLength={500}
          value={form.reason} onChange={e => set('reason',e.target.value)}/></Field></>}
      {kind === 'issue' && <Field label="Event name" required><input className="control" required minLength={2}
        value={form.event} onChange={e => set('event',e.target.value)}/></Field>}
      <Field label="Remarks" className="full-width"><textarea className="control" maxLength={500} value={form.remarks}
        onChange={e => set('remarks',e.target.value)} placeholder="Optional"/></Field>
      <div className="full-width"><ErrorMessage>{error}</ErrorMessage></div>
    </div><div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit">Save</Button></div>
  </form></Modal>;
}
