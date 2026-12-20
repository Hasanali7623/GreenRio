import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
export default function ProtectedRoute({ children }) {
  const { admin, loggedOut } = useAuth();
  const location = useLocation();
  return admin ? children : <Navigate to="/login" replace state={loggedOut ? null : { from: location.pathname === '/' ? '/dashboard' : location.pathname + location.search }}/>;
}
