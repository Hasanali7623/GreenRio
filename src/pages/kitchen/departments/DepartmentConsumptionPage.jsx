import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock3 } from 'lucide-react';
import { PageHeading } from '../../../components/common/UI.jsx';
import DepartmentUsageForm from '../../../components/departments/DepartmentUsageForm.jsx';
import DepartmentUsageTable from '../../../components/departments/DepartmentUsageTable.jsx';
import { KITCHEN_DEPARTMENTS } from '../../../services/departmentLedger.js';

export default function DepartmentConsumptionPage() {
  const [params] = useSearchParams();
  const requested = params.get('department');
  const department = KITCHEN_DEPARTMENTS.includes(requested) ? requested : '';
  return <>
    <PageHeading title="Daily kitchen usage" subtitle="Record used and wasted stock from the central kitchen inventory."/>
    <section className="panel form-panel">
      <div className="panel-heading"><div><h2>Record stock usage</h2><p>Enter the actual usage date and time in IST.</p></div>
        <span className="panel-icon"><Clock3 size={20}/></span></div>
      <DepartmentUsageForm key={params.toString()} department={department} itemId={params.get('item')}/>
    </section>
    <DepartmentUsageTable key={'history-' + department} initialDepartment={department}/>
  </>;
}
