import React, { useState } from 'react';
import { Eye } from 'lucide-react';
import { DataTable, IconButton, Modal, Pagination, usePaged } from '../common/UI.jsx';
import { formatDate, timeIST, quantityLabel } from '../../utils/dates.js';
import { TYPE_LABELS } from '../../services/ledger.js';
import { stockHistoryTransactions, displayKitchenHistory } from '../../services/departmentLedger.js';

function TransactionDetails({ transaction, item, onClose }) {
  const t = displayKitchenHistory(transaction);
  const details = [
    ['Transaction ID',t.id],['Movement',TYPE_LABELS[t.type]],['Date',formatDate(t.date)],
    ['Recorded at',formatDate(t.at) + ' · ' + timeIST(t.at)],['Quantity',quantityLabel(t.quantity,item.unit)],
    ['Recorded by',t.adminName],['Department',t.kitchenDepartment],['Event',t.event],
    ['Expiry',t.expiryDate ? formatDate(t.expiryDate) : ''],['Reason',t.reason],['Remarks',t.remarks]
  ].filter(([,v]) => v !== '' && v != null);
  return <Modal title="Transaction details" onClose={onClose}><div className="modal-body detail-grid">
    {details.map(([label,value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
  </div></Modal>;
}
export default function TransactionTable({ state, itemId }) {
  const [selected,setSelected] = useState(null);
  const item = state.items.find(i => i.id === itemId);
  const rows = stockHistoryTransactions(state).filter(t => t.itemId === itemId && t.type !== 'OPENING');
  const paged = usePaged(rows,8);
  const columns = [
    { key: 'date', label: 'Date', render: t => formatDate(t.date) },
    { key: 'type', label: 'Movement', render: t => TYPE_LABELS[t.type] || t.type },
    { key: 'quantity', label: 'Quantity', render: t => quantityLabel(t.quantity,item.unit) },
    { key: 'adminName', label: 'Recorded by' },
    { key: 'action', label: '', render: t => <IconButton label="View transaction" onClick={() => setSelected(t)}><Eye size={16}/></IconButton> }
  ];
  return <section className="panel table-panel">
    <div className="panel-heading"><div><h2>Item history</h2></div></div>
    <DataTable columns={columns} rows={paged.rows}/><Pagination {...paged} total={rows.length}/>
    {selected && <TransactionDetails transaction={selected} item={item} onClose={() => setSelected(null)}/>}
  </section>;
}
