import React from 'react';
import ReactDOM from 'react-dom/client';
import { ExtensionApp } from './ExtensionApp';
import './index.css';

// Immediately apply popup fixed layout if mode=popup is detected in query params
if (typeof window !== 'undefined' && window.location.search.includes('mode=popup')) {
  document.documentElement.classList.add('extension-popup');
  document.body.classList.add('extension-popup');
}

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <ExtensionApp />
    </React.StrictMode>
  );
}
