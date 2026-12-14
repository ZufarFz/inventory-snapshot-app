import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { createWebApi } from './lib/api';
import './index.css';

if (typeof window !== 'undefined' && !window.electronAPI) {
  window.electronAPI = createWebApi();
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
