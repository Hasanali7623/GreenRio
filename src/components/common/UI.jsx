import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { Search, ChevronLeft, ChevronRight, X, PackageOpen, AlertCircle, LoaderCircle,
  Armchair, CalendarDays, History, Snowflake, Wheat, Utensils, ClipboardCheck, FileBarChart, ScrollText } from 'lucide-react';

const headingIcons = {
  '/banquet/inventory': Armchair, '/banquet/monthly-count': CalendarDays, '/banquet/monthly-history': History,
  '/kitchen/cold-items': Snowflake, '/kitchen/kirana-items': Wheat, '/kitchen/department-consumption': Utensils,
  '/kitchen/daily-count': ClipboardCheck, '/kitchen/daily-history': History,
  '/reports': FileBarChart, '/activity-logs': ScrollText
};

export function Button({ variant = 'primary', size = '', className = '', children, ...props }) {
  return <button className={`btn btn-${variant} ${size ? 'btn-' + size : ''} ${className}`} {...props}>{children}</button>;
}
export function IconButton({ label, className = '', children, ...props }) {
  return <button type="button" aria-label={label} title={label} className={'icon-btn ' + className} {...props}>{children}</button>;
}
export function PageHeading({ title, subtitle, children, eyebrow }) {
  const { pathname } = useLocation();
  const Icon = headingIcons[pathname] || PackageOpen;
  return <div className="page-heading">
    <div className="page-heading-content"><span className="page-heading-icon" aria-hidden="true"><Icon size={24}/></span>
      <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div></div>
    {children && <div className="heading-actions">{children}</div>}
  </div>;
}
export function Field({ label, required, hint, children, className = '' }) {
  const generatedId = useId();
  const id = React.isValidElement(children) && children.props.id ? children.props.id : generatedId;
  let control = children;
  if (React.isValidElement(children)) {
    if (children.type === 'div') {
      control = React.cloneElement(children, {}, React.Children.map(children.props.children, child =>
        React.isValidElement(child) && child.type === 'input' ? React.cloneElement(child, { id }) : child));
    } else control = React.cloneElement(children, { id });
  }
  return <div className={'field ' + className}>
    <div className="field-label"><label htmlFor={id}>{label}</label>{required && <span className="required" aria-hidden="true"> *</span>}</div>
    {control}{hint && <span className="field-hint">{hint}</span>}
  </div>;
}
export function SearchBox({ value, onChange, placeholder = 'Search...', className = '' }) {
  return <div className={'search-box ' + className}><Search size={17}/><input aria-label={placeholder} value={value}
    onChange={e => onChange(e.target.value)} placeholder={placeholder}/>{value && <button type="button" aria-label="Clear search" onClick={() => onChange('')}><X size={14}/></button>}</div>;
}
export function Select({ className = '', children, ...props }) {
  return <select className={'control select-control ' + className} {...props}>{children}</select>;
}
const badgeStyles = {
  'In stock': 'green', 'Low stock': 'orange', 'Out of stock': 'red', 'Expired': 'red', 'Expiring soon': 'orange',
  'Added': 'green', 'Updated': 'blue', 'Deleted': 'red', 'Stock IN': 'green', 'Stock OUT': 'orange', 'Finalized': 'purple',
  'Pending': 'orange', 'Draft': 'blue', 'Returned': 'blue', 'Damaged': 'red', 'Missing': 'red', 'Wastage': 'orange',
  'Matched': 'green', 'Shortage': 'red', 'Excess': 'orange',
  'Stock issued': 'orange', 'Consumption recorded': 'blue', 'Wastage recorded': 'orange', 'Stock returned': 'green'
};
export function Badge({ children, tone, dot = true }) {
  const color = tone || badgeStyles[children] || 'slate';
  return <span className={'badge badge-' + color}>{dot && <i/>}{children}</span>;
}
export function EmptyState({ title = 'No records found', text = 'Try changing your search or filters.', children }) {
  return <div className="empty-state"><span className="empty-icon"><PackageOpen size={23}/></span>
    <strong>{title}</strong><p>{text}</p>{children}</div>;
}
export function ErrorMessage({ children }) {
  return children ? <div role="alert" className="form-error"><AlertCircle size={17}/><span>{children}</span></div> : null;
}
export function Pagination({ page, setPage, total, pageSize = 10 }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(page, pages);
  return <div className="pagination">
    <span>Showing {total ? (current - 1) * pageSize + 1 : 0}–{Math.min(current * pageSize, total)} of {total}</span>
    <div><IconButton label="Previous page" disabled={current <= 1} onClick={() => setPage(current - 1)}><ChevronLeft size={16}/></IconButton>
      <span className="page-number">{current} / {pages}</span>
      <IconButton label="Next page" disabled={current >= pages} onClick={() => setPage(current + 1)}><ChevronRight size={16}/></IconButton></div>
  </div>;
}
export function DataTable({ columns, rows, rowKey = row => row.id, emptyText, className = '' }) {
  return <div className={'table-scroll ' + className}><table className="data-table">
    <thead><tr>{columns.map(c => <th key={c.key} className={c.className || ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={rowKey(row)}>{columns.map(c => <td key={c.key} className={c.className || ''}>{c.render ? c.render(row) : row[c.key] ?? '—'}</td>)}</tr>)}</tbody>
  </table>{!rows.length && <EmptyState text={emptyText}/>}</div>;
}
const modalStack = [];
let bodyOverflow = '';
export function Modal({ title, subtitle, children, onClose, wide = false }) {
  const { pathname } = useLocation();
  const titleId = useId();
  const box = useRef(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    if (!modalStack.length) bodyOverflow = document.body.style.overflow;
    modalStack.push(titleId);
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      const first = box.current?.querySelector('[autofocus], input:not([disabled]), select:not([disabled]), button:not([disabled])');
      first?.focus();
    }, 0);
    function keydown(e) {
      if (modalStack.at(-1) !== titleId) return;
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab' && box.current) {
        const focusable = [...box.current.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]')];
        if (!focusable.length) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', keydown);
    return () => {
      clearTimeout(timer); document.removeEventListener('keydown', keydown);
      const index = modalStack.indexOf(titleId); if (index >= 0) modalStack.splice(index, 1);
      if (!modalStack.length) document.body.style.overflow = bodyOverflow;
      if (previous?.isConnected) previous.focus?.();
    };
  }, []);
  return createPortal(<div className={'modal-overlay' + (pathname === '/dashboard' ? '' : ' workspace-modal')} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} className={'modal-box ' + (wide ? 'modal-wide' : '')}>
      <div className="modal-header"><div><h2 id={titleId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <IconButton label="Close dialog" onClick={onClose}><X size={19}/></IconButton></div>
      {children}
    </section>
  </div>, document.body);
}
export function ConfirmDialog({ title, children, confirmLabel = 'Confirm', danger = false, onConfirm, onClose }) {
  return <Modal title={title} onClose={onClose}><div className="modal-body">{children}</div>
    <div className="modal-actions"><Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>{confirmLabel}</Button></div></Modal>;
}
export function SkeletonPage() {
  return <div className="skeleton-page" aria-label="Loading page" aria-busy="true">
    <div className="skeleton sk-title"/><div className="skeleton sk-line"/>
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mt-6">{[1,2,3,4].map(n => <div key={n} className="skeleton sk-card"/>)}</div>
    <div className="skeleton sk-panel"/><LoaderCircle size={16} className="sr-only"/>
  </div>;
}
export { usePaged } from '../../hooks/usePaged.js';

export function ResponsiveDataTable({ columns, rows, rowKey = row => row.id, titleKey, actionKeys = [], emptyText }) {
  const title = columns.find(c => c.key === titleKey) || columns[0];
  const actions = columns.filter(c => actionKeys.includes(c.key));
  const fields = columns.filter(c => c !== title && !actionKeys.includes(c.key));
  const value = (column,row) => column.render ? column.render(row) : row[column.key] ?? '—';
  return <>
    <div className="desktop-responsive-table"><DataTable columns={columns} rows={rows} rowKey={rowKey} emptyText={emptyText}/></div>
    <div className="mobile-responsive-cards">
      {!rows.length && <EmptyState text={emptyText}/>}
      {rows.map(row => <article className="mobile-stock-card" key={rowKey(row)}>
        <div className="mobile-card-heading"><div className="mobile-card-title">{value(title,row)}</div></div>
        <div className="mobile-stock-values">{fields.map(c => <div key={c.key}>
          <span>{c.label}</span><strong>{value(c,row)}</strong>
        </div>)}</div>
        {!!actions.length && <div className="mobile-card-actions">{actions.map(c => <React.Fragment key={c.key}>{value(c,row)}</React.Fragment>)}</div>}
      </article>)}
    </div>
  </>;
}
