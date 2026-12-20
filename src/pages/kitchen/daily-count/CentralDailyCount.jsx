import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import DateInput from '../../../components/forms/DateInput.jsx';
import { Field } from '../../../components/common/UI.jsx';
import StockCountEditor from '../../../components/inventory/StockCountEditor.jsx';
import { todayIST, isDate } from '../../../utils/dates.js';
export function CentralDailyCount() {
  const [params] = useSearchParams();
  const today = todayIST();
  const [date, setDate] = useState(isDate(params.get('period')) && params.get('period') <= today ? params.get('period') : today);
  const [category, setCategory] = useState(params.get('category') === 'Kirana Items' ? 'Kirana Items' : 'Cold Items');
  return <>
    <div className="panel selector-panel"><span className="panel-icon"><CalendarDays size={20}/></span>
      <Field label="Count date"><DateInput max={today} required value={date} onChange={v => { if (isDate(v)) setDate(v); }}/></Field>
    </div>
    <div className="tabs page-tabs">{['Cold Items','Kirana Items'].map(c => <button key={c} className={category === c ? 'selected' : ''} onClick={() => setCategory(c)}>{c}</button>)}</div>
    <StockCountEditor key={date + category} kind="daily" period={date} category={category}/>
  </>;
}
