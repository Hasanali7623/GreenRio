import React, { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
const ToastContext = createContext(null);
let toastSequence = 0;
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const notify = useCallback((message, type = 'success') => {
    const id = ++toastSequence;
    setToasts(old => [...old, { id, message, type }]);
    window.setTimeout(() => setToasts(old => old.filter(t => t.id !== id)), 4500);
  }, []);
  return <ToastContext.Provider value={notify}>
    {children}
    <div className="toast-stack" aria-live="polite">
      {toasts.map(t => <div key={t.id} className={'toast ' + (t.type === 'error' ? 'toast-error' : '')}>
        {t.type === 'error' ? <AlertCircle size={19}/> : <CheckCircle2 size={19}/>}
        <span>{t.message}</span>
        <button aria-label="Dismiss notification" onClick={() => setToasts(old => old.filter(x => x.id !== t.id))}><X size={16}/></button>
      </div>)}
    </div>
  </ToastContext.Provider>;
}
export function useToast() { return useContext(ToastContext); }
