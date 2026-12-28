import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Menu, PanelLeftClose, PanelLeftOpen, ChevronRight } from 'lucide-react';
import Sidebar from './Sidebar.jsx';
import { Brand, BrandFooter } from './Brand.jsx';
import { IconButton, ConfirmDialog } from '../common/UI.jsx';
import ThemeToggle from '../common/ThemeToggle.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useInventory } from '../../context/InventoryContext.jsx';

const pageNames = {
  '/dashboard': ['Dashboard'], '/banquet/inventory': ['Banquet Management','Inventory'],
  '/banquet/monthly-count': ['Banquet Management','Monthly Stock Count'],
  '/banquet/monthly-history': ['Banquet Management','Monthly History'],
  '/kitchen/cold-items': ['Kitchen Management','Cold Items'], '/kitchen/kirana-items': ['Kitchen Management','Kirana Items'],
  '/kitchen/department-consumption': ['Kitchen Management','Daily Usage'],
  '/kitchen/daily-count': ['Kitchen Management','Daily Stock Count'], '/kitchen/daily-history': ['Kitchen Management','Daily History'],
  '/reports': ['Reports'], '/activity-logs': ['Activity Logs']
};
function initials(name) { return name.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase(); }
export default function AppLayout() {
  const [collapsed,setCollapsed] = useState(false);
  const [mobileOpen,setMobileOpen] = useState(false);
  const [logoutOpen,setLogoutOpen] = useState(false);
  const { admin,logout } = useAuth();
  const { consolidationError } = useInventory();
  const { pathname } = useLocation();
  const crumbs = pageNames[pathname] || ['Workspace'];
  function toggleNav() {
    if (window.matchMedia('(max-width: 1023px)').matches) setMobileOpen(v => !v);
    else setCollapsed(v => !v);
  }
  return <div className={'app-shell ' + (pathname === '/dashboard' ? 'is-dashboard ' : '') + (collapsed ? 'is-collapsed' : '')}>
    <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} closeMobile={() => setMobileOpen(false)}
      onLogout={() => { setMobileOpen(false); setLogoutOpen(true); }}/>
    <div className="app-content">
      <header className="topbar">
        <div className="topbar-left">
          <IconButton label={collapsed ? 'Expand navigation' : 'Toggle navigation'} className="nav-toggle" onClick={toggleNav}>
            <span className="desktop-toggle">{collapsed ? <PanelLeftOpen size={20}/> : <PanelLeftClose size={20}/>}</span>
            <Menu className="mobile-toggle" size={21}/>
          </IconButton>
          <div className="top-divider"/>
          <div className="breadcrumbs"><span>Stock Management System</span>{crumbs.map((c,i) => <React.Fragment key={c}>
            <ChevronRight size={15}/><span className={i === crumbs.length - 1 ? 'current' : ''}>{c}</span>
          </React.Fragment>)}</div>
          <div className="mobile-brand"><Brand compact/><strong>GREEN RIO</strong></div>
        </div>
        <div className="topbar-right"><ThemeToggle/>
          <div className="user-button"><span className="avatar">{initials(admin.name)}</span>
            <span className="user-info"><strong>{admin.name}</strong><small>Administrator</small></span></div>
        </div>
      </header>
      <main className="main-area"><div className={'content-wrap' + (pathname === '/dashboard' ? '' : ' workspace-pages')}>
        {consolidationError && <div className="notice notice-warning" role="alert">Kitchen stock could not be reconciled. {consolidationError}</div>}
        <Outlet/></div></main>
      <footer className="site-footer"><BrandFooter/></footer>
    </div>
    {logoutOpen && <ConfirmDialog title="Log out of Green Rio?" confirmLabel="Logout" onClose={() => setLogoutOpen(false)}
      onConfirm={() => { setLogoutOpen(false); logout(); }}><p>You will need to sign in again to access the workspace.</p></ConfirmDialog>}
  </div>;
}
