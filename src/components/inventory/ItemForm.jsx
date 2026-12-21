import React, { useRef, useState } from 'react';
import { Modal, Field, Select, Button, ErrorMessage } from '../common/UI.jsx';
import DateInput from '../forms/DateInput.jsx';
import { useInventory } from '../../context/InventoryContext.jsx';
import { todayIST, UNITS, UNIT_LABELS } from '../../utils/dates.js';

export default function ItemForm({ item, category = 'Banquet', onClose }) {
  const { run } = useInventory();
  const kitchen = category === 'Cold Items' || category === 'Kirana Items';
  const simpleAdd = kitchen && !item;
  const submitted = useRef(false);
  const [form, setForm] = useState(() => item ? { ...item } : {
    name: '', category, unit: 'Piece', minStock: kitchen ? '' : '0', initialQuantity: '0', initialPrice: '', brand: '', expiryDate: '', date: todayIST()
  });
  const [error, setError] = useState('');
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  function submit(e) {
    e.preventDefault();
    if (submitted.current) return;
    submitted.current = true;
    try {
      if (item) run('editItem', [item.id, form], 'Item updated successfully.');
      else run('addItem', [form], 'Item added to inventory.');
      onClose();
    } catch (err) { submitted.current = false; setError(err.message); }
  }
  return <Modal title={item ? 'Edit inventory item' : 'Add inventory item'} subtitle={category} onClose={onClose}>
    <form onSubmit={submit}><div className="modal-body form-grid">
      <Field label="Item name" required><input className="control" required minLength={2} maxLength={100} value={form.name}
        onChange={e => set('name', e.target.value)} placeholder={category === 'Cold Items' ? 'e.g. Mineral Water' : category === 'Kirana Items' ? 'e.g. Basmati Rice' : 'e.g. Dinner Plate'}/></Field>
      <Field label="Unit" required><Select value={form.category === 'Banquet' ? 'Piece' : form.unit}
        disabled={!!item || form.category === 'Banquet'} onChange={e => set('unit', e.target.value)}>
        {UNITS.map(u => <option key={u} value={u}>{kitchen ? UNIT_LABELS[u] : u}</option>)}</Select></Field>
      {simpleAdd && <Field label="Opening stock" required><input className="control" type="number" min="0" step="0.001" required
        value={form.initialQuantity} placeholder="e.g. 10" onChange={e => set('initialQuantity', e.target.value)}/></Field>}
      <Field label={kitchen ? 'Low stock alert (optional)' : 'Minimum stock'} required={!kitchen}
        hint={kitchen ? 'Leave blank to turn off low-stock alerts.' : undefined}>
        <input className="control" type="number" min="0" step="0.001" required={!kitchen}
          value={form.minStock ?? ''} placeholder={kitchen ? 'e.g. 5' : undefined} onChange={e => set('minStock', e.target.value)}/></Field>
      {form.category === 'Cold Items' && !simpleAdd && <>
        <Field label="Brand"><input className="control" maxLength={80} value={form.brand} onChange={e => set('brand', e.target.value)} placeholder="Optional"/></Field>
        <Field label="Expiry date"><DateInput value={form.expiryDate || ''} onChange={v => set('expiryDate', v)}/></Field>
      </>}
      {!item && !simpleAdd && <>
        <Field label="Initial quantity" required><input className="control" type="number" min="0" step="0.001" required value={form.initialQuantity}
          onChange={e => set('initialQuantity', e.target.value)}/></Field>
        <Field label="Stock date" required><DateInput max={todayIST()} required value={form.date} onChange={v => set('date', v)}/></Field>
      </>}
      <div className="full-width"><ErrorMessage>{error}</ErrorMessage></div>
    </div><div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit">{item ? 'Save changes' : 'Add item'}</Button></div></form>
  </Modal>;
}
