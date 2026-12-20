import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, Link } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { InventoryProvider } from './context/InventoryContext.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import ManagementLayout from './components/layout/ManagementLayout.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import { SkeletonPage, PageHeading } from './components/common/UI.jsx';

const Login = lazy(() => import('./pages/auth/LoginPage.jsx'));
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard.jsx'));
const Inventory = lazy(() => import('./pages/banquet/inventory/InventoryPage.jsx'));
const MonthlyCount = lazy(() => import('./pages/banquet/monthly-count/MonthlyCount.jsx'));
const MonthlyHistory = lazy(() => import('./pages/banquet/monthly-history/MonthlyHistory.jsx'));
const DailyCount = lazy(() => import('./pages/kitchen/daily-count/DailyCount.jsx'));
const DailyHistory = lazy(() => import('./pages/kitchen/daily-history/DailyHistory.jsx'));
const Usage = lazy(() => import('./pages/kitchen/departments/DepartmentConsumptionPage.jsx'));
const Reports = lazy(() => import('./pages/reports/ReportsPage.jsx'));
const Activity = lazy(() => import('./pages/activity-logs/ActivityLogs.jsx'));
function NotFound() {
  return <><PageHeading title="Page not found" subtitle="This workspace page does not exist."/>
    <Link to="/dashboard" className="btn btn-primary">Return to dashboard</Link></>;
}
export default function App() {
  return <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AuthProvider><ToastProvider><InventoryProvider>
    <Suspense fallback={<SkeletonPage/>}><Routes>
      <Route path="/login" element={<Login/>}/>
      <Route path="/" element={<ProtectedRoute><AppLayout/></ProtectedRoute>}>
        <Route index element={<Navigate to="/dashboard" replace/>}/>
        <Route path="dashboard" element={<Dashboard/>}/>
        <Route path="banquet" element={<ManagementLayout kind="banquet"/>}>
          <Route index element={<Navigate to="inventory" replace/>}/>
          <Route path="inventory" element={<Inventory category="Banquet"/>}/>
          <Route path="monthly-count" element={<MonthlyCount/>}/>
          <Route path="monthly-history" element={<MonthlyHistory/>}/>
        </Route>
        <Route path="kitchen" element={<ManagementLayout kind="kitchen"/>}>
          <Route index element={<Navigate to="cold-items" replace/>}/>
          <Route path="cold-items" element={<Inventory category="Cold Items" key="cold"/>}/>
          <Route path="kirana-items" element={<Inventory category="Kirana Items" key="kirana"/>}/>
          <Route path="department-consumption" element={<Usage/>}/>
          <Route path="daily-count" element={<DailyCount/>}/>
          <Route path="daily-history" element={<DailyHistory/>}/>
        </Route>
        <Route path="reports" element={<Reports/>}/>
        <Route path="activity-logs" element={<Activity/>}/>
        <Route path="*" element={<NotFound/>}/>
      </Route>
    </Routes></Suspense>
  </InventoryProvider></ToastProvider></AuthProvider></BrowserRouter>;
}
