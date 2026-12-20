import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatDate, isDate } from '../../utils/dates.js';

function parseDate(text) {
  if (isDate(text)) return text;
  const match = text.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
  const digits = text.match(/^(\d{2})(\d{2})(\d{4})$/);
  const parts = match || digits;
  if (!parts) return '';
  const date = `${parts[3]}-${parts[2].padStart(2,'0')}-${parts[1].padStart(2,'0')}`;
  return isDate(date) ? date : '';
}
export default function DateInput({ value = '', onChange, min, max, required = false, className = '', id, 'aria-label': ariaLabel }) {
  const [text,setText] = useState(() => value ? formatDate(value) : '');
  const [invalid,setInvalid] = useState(false);
  const [fallback,setFallback] = useState(false);
  const input = useRef(null);
  const picker = useRef(null);
  useEffect(() => {
    setText(value ? formatDate(value) : '');
    const inRange = !value || ((!min || value >= min) && (!max || value <= max));
    setInvalid(!inRange);
    input.current?.setCustomValidity(inRange ? '' : 'Choose a date within the allowed range.');
  }, [value, min, max]);
  useEffect(() => { if (fallback) picker.current?.focus(); }, [fallback]);
  function valid(date) { return !!date && (!min || date >= min) && (!max || date <= max); }
  function change(raw) {
    setText(raw);
    const date = parseDate(raw);
    const acceptable = !raw || valid(date);
    input.current?.setCustomValidity(acceptable ? '' : 'Enter a valid date in DD/MM/YYYY format within the allowed range.');
    setInvalid(!acceptable);
    if (!raw) onChange('');
    else if (acceptable) onChange(date);
  }
  function openPicker() {
    try {
      if (picker.current?.showPicker) { picker.current.showPicker(); return; }
    } catch { /* Use the visible native picker when showPicker is unavailable. */ }
    setFallback(true);
  }
  return <div className={'date-input ' + className}>
    <input id={id} ref={input} className={'control ' + (invalid ? 'date-invalid' : '')} type="text" inputMode="numeric"
      aria-label={ariaLabel} aria-invalid={invalid || undefined} required={required} autoComplete="off" maxLength={10}
      placeholder="DD/MM/YYYY" value={text} onChange={e => change(e.target.value)}
      onBlur={() => { const date = parseDate(text); if (valid(date)) setText(formatDate(date)); else if (!text && required && value) setText(formatDate(value)); }}/>
    <button className="date-picker-button" type="button" aria-label={ariaLabel ? `Open calendar for ${ariaLabel}` : 'Open calendar'}
      onClick={openPicker}><CalendarDays size={16}/></button>
    <input ref={picker} form="date-picker-control" type="date" className={fallback ? 'native-date-fallback' : 'native-date-hidden'} aria-hidden={!fallback}
      tabIndex={fallback ? 0 : -1} min={min} max={max} value={value}
      onChange={e => { if (e.target.value) { onChange(e.target.value); setText(formatDate(e.target.value)); setInvalid(false); } setFallback(false); }}
      onBlur={() => setFallback(false)}/>
  </div>;
}
