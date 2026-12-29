import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import './Storefront.css';
import reportWebVitals from './reportWebVitals';

const AdminApp = React.lazy(() => import('./admin/AdminApp'));
const isAdminRoute = /^\/admin(?:\/|$)/.test(window.location.pathname);

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <React.Suspense fallback={<div style={{ padding: 40, fontFamily: "sans-serif" }}>Loading workspace…</div>}>
      {isAdminRoute ? <AdminApp /> : <App />}
    </React.Suspense>
  </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
