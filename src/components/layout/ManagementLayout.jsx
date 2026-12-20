import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';

const sections = {
  banquet: [['Inventory','/banquet/inventory'],['Monthly Count','/banquet/monthly-count'],['History','/banquet/monthly-history']],
  kitchen: [['Cold Items','/kitchen/cold-items'],['Kirana Items','/kitchen/kirana-items'],
    ['Daily Usage','/kitchen/department-consumption'],
    ['Daily Count','/kitchen/daily-count'],['History','/kitchen/daily-history']]
};
export default function ManagementLayout({ kind }) {
  return <>
    <nav className="management-nav" aria-label={kind === 'banquet' ? 'Banquet Management' : 'Kitchen Management'}>
      {sections[kind].map(([label,to]) => <NavLink key={to} to={to} className={({isActive}) => isActive ? 'selected' : ''}>{label}</NavLink>)}
    </nav>
    <Outlet/>
  </>;
}
