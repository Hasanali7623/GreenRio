import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Armchair, CookingPot, ChartNoAxesCombined, ClipboardList, LogOut, X } from 'lucide-react';
import { Brand } from './Brand.jsx';
import { IconButton } from '../common/UI.jsx';

const links = [
  ['Dashboard', '/dashboard', LayoutDashboard],
  ['Banquet Management', '/banquet', Armchair],
  ['Kitchen Management', '/kitchen', CookingPot],
  ['Reports', '/reports', ChartNoAxesCombined],
  ['Activity Logs', '/activity-logs', ClipboardList]
];
export default function Sidebar({ collapsed, mobileOpen, closeMobile, onLogout }) {
  return <>
    {mobileOpen && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={closeMobile}/>}
    <aside className={'sidebar ' + (collapsed ? 'sidebar-collapsed ' : '') + (mobileOpen ? 'sidebar-open' : '')}>
      <div className="sidebar-brand"><Brand compact={collapsed && !mobileOpen} onDark/>
        <IconButton label="Close navigation" className="mobile-close" onClick={closeMobile}><X size={19}/></IconButton></div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        <div className="sidebar-label" aria-hidden="true">Workspace</div>
        {links.map(([label,to,Icon]) => <NavLink key={to} to={to} title={collapsed ? label : undefined}
          onClick={closeMobile} className={({ isActive }) => 'nav-item ' + (isActive ? 'nav-active' : '')}>
          <Icon size={20}/><span>{label}</span></NavLink>)}
      </nav>
      <div className="sidebar-bottom"><button className="nav-item logout-nav" title={collapsed ? 'Logout' : undefined}
        onClick={onLogout}><LogOut size={20}/><span>Logout</span></button></div>
    </aside>
  </>;
}
