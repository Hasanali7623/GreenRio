import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Trash2, Eye, ArrowDownToLine, ArrowUpFromLine, RotateCcw, TriangleAlert } from 'lucide-react';
import { useInventory } from '../../../context/InventoryContext.jsx';
import { getBalance, stockStatus, expiryStatus } from '../../../services/ledger.js';
import { todayIST, formatDate, quantityLabel, number } from '../../../utils/dates.js';
import { Badge, Button, DataTable, EmptyState, ErrorMessage, Field, IconButton, Modal, PageHeading, Pagination, SearchBox, Select, usePaged } from '../../../components/common/UI.jsx';
import ItemForm from '../../../components/inventory/ItemForm.jsx';
import StockEntryModal from '../../../components/inventory/StockEntryModal.jsx';
import TransactionTable from '../../../components/inventory/TransactionTable.jsx';

function DeleteItem({ item, balance, onClose }) {
  const { run } = useInventory();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const blocked = balance.owned > 0 || balance.issued > 0;
  function submit(e) {
    e.preventDefault();
    try { run('deleteItem', [item.id, reason], 'Item deleted from active inventory. Its history is preserved.'); onClose(); }
    catch (err) { setError(err.message); }
  }
  return <Modal title="Delete inventory item?" subtitle={item.name} onClose={onClose}><form onSubmit={submit}>
    <div className="modal-body space-y-4">
      {blocked ? <div className="notice notice-warning"><TriangleAlert size={18}/><span>Resolve remaining stock and outstanding issues before deleting this item.</span></div>
        : <p className="body-copy">This item will be removed from active inventory. Its transactions and activity history will remain available.</p>}
      <Field label="Deletion reason" required><textarea className="control" required minLength={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)}/></Field>
      <ErrorMessage>{error}</ErrorMessage>
    </div><div className="modal-actions"><Button variant="secondary" type="button" onClick={onClose}>Cancel</Button>
      <Button variant="danger" type="submit" disabled={blocked}>Delete item</Button></div>
  </form></Modal>;
}
function ItemDetails({ item, balance, state, onClose, onAction }) {
  const base = '?item=' + encodeURIComponent(item.id);
  return <Modal title={item.name} subtitle={`${item.id} · ${item.category}`} onClose={onClose} wide>
    <div className="modal-body space-y-5">
      <div className="detail-grid">
        <div><span>Available</span><strong>{quantityLabel(balance.available, item.unit)}</strong></div>
        {item.category === 'Banquet' && <div><span>Issued</span><strong>{quantityLabel(balance.issued, item.unit)}</strong></div>}
        <div><span>{item.category === 'Banquet' ? 'Minimum stock' : 'Low stock alert'}</span>
          <strong>{item.minStock == null || item.minStock === '' ? 'Not set' : quantityLabel(item.minStock, item.unit)}</strong></div>
      </div>
      <div className="quick-actions">
        <Button variant="secondary" onClick={() => onAction('purchase')}><ArrowDownToLine size={16}/> Purchase</Button>
        {item.category === 'Banquet' ? <>
          <Button variant="secondary" onClick={() => onAction('issue')}><ArrowUpFromLine size={16}/> Issue</Button>
          <Button variant="secondary" disabled={!balance.issued} onClick={() => onAction('return')}><RotateCcw size={16}/> Return</Button>
        </> : <Link className="btn btn-secondary" to={'/kitchen/department-consumption' + base} onClick={onClose}>Record usage</Link>}
        {item.category === 'Banquet' && <Button variant="secondary" onClick={() => onAction('loss')}><TriangleAlert size={16}/> Damage / loss</Button>}
      </div>
      <TransactionTable state={state} itemId={item.id}/>
    </div>
  </Modal>;
}
export default function InventoryPage({ category = 'Banquet' }) {
  const { state } = useInventory();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('All statuses');
  const [expiry, setExpiry] = useState('All expiry dates');
  const [modal, setModal] = useState(null);
  const today = todayIST();
  const title = category === 'Banquet' ? 'Banquet inventory' : category;
  const rows = useMemo(() => state.items.filter(i => i.category === category && !i.deletedAt).map(i => {
    const balance = getBalance(state.transactions, i.id);
    const purchases = state.transactions.filter(t => t.itemId === i.id && ['IN', 'OPENING'].includes(t.type)).map(t => t.date).sort();
    return { ...i, ...balance, status: stockStatus(balance.available, i.minStock), expiryStatus: expiryStatus(i, today, state.settings.expiryDays),
      lastPurchase: purchases.at(-1) || i.purchaseDate };
  }).filter(i => [i.name, i.id, i.brand].join(' ').toLowerCase().includes(search.toLowerCase()) &&
    (status === 'All statuses' || i.status === status) && (expiry === 'All expiry dates' || i.expiryStatus === expiry)),
  [state, category, search, status, expiry, today]);
  const paged = usePaged(rows, 10);
  const columns = [
    { key: 'id', label: 'Item ID', className: 'muted-cell' },
    { key: 'name', label: 'Item name', render: i => <div className="cell-stack"><strong>{i.name}</strong>
      {category === 'Cold Items' && i.expiryStatus && <Badge>{i.expiryStatus}</Badge>}</div> },
    ...(category === 'Cold Items' ? [{ key: 'brand', label: 'Brand', render: i => i.brand || '—' }] : []),
    ...(category === 'Banquet' ? [
      { key: 'owned', label: 'Total', render: i => number(i.owned) }, { key: 'available', label: 'Available', render: i => number(i.available) },
      { key: 'issued', label: 'Issued', render: i => number(i.issued) },
      { key: 'damaged', label: 'Damaged', render: i => number(state.transactions.filter(t => t.itemId === i.id && t.type === 'DAMAGE').reduce((s,t) => s + t.quantity, 0)) }
    ] : [
      { key: 'available', label: 'Available', render: i => number(i.available) }, { key: 'unit', label: 'Unit' },
      { key: 'lastPurchase', label: category === 'Cold Items' ? 'Purchase date' : 'Last purchase', render: i => formatDate(i.lastPurchase) },
      ...(category === 'Cold Items' ? [{ key: 'expiryDate', label: 'Expiry', render: i => formatDate(i.expiryDate) }] : [])
    ]),
    { key: 'minStock', label: category === 'Banquet' ? 'Minimum' : 'Low stock alert',
      render: i => i.minStock == null || i.minStock === '' ? '—' : number(i.minStock) },
    { key: 'status', label: 'Status', render: i => <Badge>{i.status}</Badge> },
    { key: 'createdBy', label: 'Added by' }, { key: 'updatedBy', label: 'Last updated by' },
    { key: 'actions', label: 'Actions', render: i => <div className="row-actions">
      <IconButton label={'View ' + i.name} onClick={() => setModal({ type: 'view', item: i })}><Eye size={16}/></IconButton>
      <IconButton label={'Edit ' + i.name} onClick={() => setModal({ type: 'edit', item: i })}><Pencil size={16}/></IconButton>
      <IconButton label={'Delete ' + i.name} className="danger-icon" onClick={() => setModal({ type: 'delete', item: i })}><Trash2 size={16}/></IconButton>
    </div> }
  ];
  return <>
    <PageHeading title={title} subtitle={category === 'Banquet' ? 'Manage reusable items, issues, returns and stock levels.' : `Manage ${category.toLowerCase()}, purchases and stock levels.`}>
      <Button variant="secondary" onClick={() => setModal({ type: 'purchase' })}><ArrowDownToLine size={17}/> Record purchase</Button>
      {category === 'Banquet' && <Button variant="secondary" onClick={() => setModal({ type: 'loss' })}><TriangleAlert size={17}/> Record damage / loss</Button>}
      <Button onClick={() => setModal({ type: 'add' })}><Plus size={18}/> Add item</Button>
    </PageHeading>
    <section className="panel table-panel"><div className="panel-heading"><div><h2>Inventory items</h2><p>{rows.length} matching items</p></div></div>
      <div className="table-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search items..."/>
        <Select aria-label="Stock status" value={status} onChange={e => setStatus(e.target.value)}>
          {['All statuses', 'In stock', 'Low stock', 'Out of stock'].map(s => <option key={s}>{s}</option>)}</Select>
        {category === 'Cold Items' && <Select aria-label="Expiry status" value={expiry} onChange={e => setExpiry(e.target.value)}>
          {['All expiry dates', 'Expired', 'Expiring soon'].map(s => <option key={s}>{s}</option>)}</Select>}
      </div>
      <DataTable className="inventory-table desktop-inventory-table" columns={columns} rows={paged.rows}/>
      <div className="mobile-inventory-cards">{!rows.length && <EmptyState/>}{paged.rows.map(i => <article className="mobile-stock-card" key={i.id}>
        <div className="mobile-card-heading"><div><strong>{i.name}</strong><small>{i.id}{i.brand ? ' · ' + i.brand : ''}</small></div><Badge>{i.status}</Badge></div>
        {i.expiryStatus && <Badge>{i.expiryStatus}</Badge>}
        <div className="mobile-stock-values">
          {[['Available',quantityLabel(i.available,i.unit)],
            [category === 'Banquet' ? 'Minimum' : 'Low stock alert', i.minStock == null || i.minStock === '' ? 'Not set' : quantityLabel(i.minStock,i.unit)],
            ...(category === 'Banquet' ? [['Total',number(i.owned)],['Issued',number(i.issued)]] :
              [['Last purchase',formatDate(i.lastPurchase)]]),
            ...(category === 'Cold Items' ? [['Expiry',formatDate(i.expiryDate)]] : [])].map(([label,value]) =>
              <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
        </div>
        <div className="mobile-card-actions">{columns.at(-1).render(i)}</div>
      </article>)}</div>
      <Pagination {...paged} total={rows.length}/>
    </section>
    {(modal?.type === 'add' || modal?.type === 'edit') && <ItemForm category={category} item={modal.item} onClose={() => setModal(null)}/>}
    {['purchase','loss','issue','return'].includes(modal?.type) && <StockEntryModal category={category} kind={modal.type} item={modal.item} onClose={() => setModal(null)}/>}
    {modal?.type === 'delete' && <DeleteItem item={modal.item} balance={modal.item} onClose={() => setModal(null)}/>}
    {modal?.type === 'view' && <ItemDetails item={modal.item} balance={modal.item} state={state} onAction={type => setModal({ type, item: modal.item })} onClose={() => setModal(null)}/>}
  </>;
}
