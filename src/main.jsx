import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import './index.css';
import './green-rio.css';
import './dark-mode.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><ThemeProvider><App/></ThemeProvider></React.StrictMode>);
