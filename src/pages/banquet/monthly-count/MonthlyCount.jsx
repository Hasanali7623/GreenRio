import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { PageHeading, Select, Field } from '../../../components/common/UI.jsx';
import StockCountEditor from '../../../components/inventory/StockCountEditor.jsx';
import { todayIST, dateLabel, isDate } from '../../../utils/dates.js';
export default function MonthlyCount() {
  const today = todayIST();
  const [params] = useSearchParams();
  const initial = isDate((params.get('period') || '') + '-01') && params.get('period') <= today.slice(0,7) && Number(params.get('period').slice(0,4)) >= Number(today.slice(0,4)) - 5 ? params.get('period') : today.slice(0,7);
  const [month, setMonth] = useState(initial.slice(5));
  const [year, setYear] = useState(initial.slice(0,4));
  const period = year + '-' + month;
  const currentYear = Number(today.slice(0,4));
  return <>
    <PageHeading title="Monthly stock count" subtitle="Verify reusable banquet stock and finalize the monthly balance."/>
    <div className="panel selector-panel"><span className="panel-icon"><CalendarDays size={20}/></span>
      <Field label="Month"><Select value={month} onChange={e => setMonth(e.target.value)}>
        {Array.from({length:12}, (_,i) => String(i+1).padStart(2,'0')).map(m =>
          <option key={m} value={m} disabled={year === today.slice(0,4) && m > today.slice(5,7)}>{dateLabel('2024-' + m + '-01', {month:'long'})}</option>)}
      </Select></Field>
      <Field label="Year"><Select value={year} onChange={e => {
        const y = e.target.value; setYear(y);
        if (y === today.slice(0,4) && month > today.slice(5,7)) setMonth(today.slice(5,7));
      }}>{Array.from({length:6}, (_,i) => String(currentYear - i)).map(y => <option key={y}>{y}</option>)}</Select></Field>
    </div>
    <StockCountEditor key={period} kind="monthly" period={period} category="Banquet"/>
  </>;
}
