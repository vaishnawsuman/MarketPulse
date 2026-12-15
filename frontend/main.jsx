import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './src/App.jsx';
import { AuthProvider } from './src/auth/AuthProvider.jsx';
import './src/styles.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider><BrowserRouter><App /></BrowserRouter></AuthProvider>
  </React.StrictMode>,
);
