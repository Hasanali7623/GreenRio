import React, { createContext, useContext, useLayoutEffect, useState } from 'react';

const ThemeContext = createContext(null);
const storageKey = 'green-rio-theme';

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#14221a' : '#12372A');
    try { localStorage.setItem(storageKey, theme); } catch { /* The toggle still works without storage. */ }
  }, [theme]);

  useLayoutEffect(() => {
    function syncTheme(event) {
      if (event.key === storageKey || event.key === null) setTheme(event.newValue === 'dark' ? 'dark' : 'light');
    }
    window.addEventListener('storage', syncTheme);
    return () => window.removeEventListener('storage', syncTheme);
  }, []);

  return <ThemeContext.Provider value={{ theme, toggleTheme: () => setTheme(current => current === 'dark' ? 'light' : 'dark') }}>
    {children}
  </ThemeContext.Provider>;
}

export function useTheme() { return useContext(ThemeContext); }
