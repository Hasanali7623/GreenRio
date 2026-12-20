import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { mockService, STORAGE_KEY } from '../services/mockService.js';
import { useAuth } from './AuthContext.jsx';
import { useToast } from './ToastContext.jsx';
const InventoryContext = createContext(null);
export function InventoryProvider({ children }) {
  const [state, setState] = useState(() => mockService.read());
  const { admin } = useAuth();
  const notify = useToast();
  const [consolidationError, setConsolidationError] = useState('');
  useLayoutEffect(() => {
    if (!admin?.id || state.kitchenConsolidation) return;
    try {
      setState(mockService.consolidateKitchen(admin).state);
      setConsolidationError('');
    } catch (error) { setConsolidationError(error.message); }
  }, [admin?.id, state.kitchenConsolidation]);
  useEffect(() => {
    const update = e => { if (e.key === STORAGE_KEY) setState(mockService.read()); };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, []);
  function run(method, args = [], message = '') {
    const response = mockService[method](...args, admin);
    setState(response.state);
    if (message) notify(message);
    return response.result;
  }
  return <InventoryContext.Provider value={{ state, run, consolidationError }}>{children}</InventoryContext.Provider>;
}
export function useInventory() { return useContext(InventoryContext); }
