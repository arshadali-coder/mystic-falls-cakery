import { useEffect, useState } from 'react';

export function productPath(item) {
  return `/products/${encodeURIComponent(item.id)}`;
}

export function safeShopReturn(path, fallback = '/account') {
  if (typeof path !== 'string') return fallback;
  return /^(?:\/(?:cart|checkout)(?:\?buy=1)?|\/products\/[A-Za-z0-9_%-]+|\/account|\/assistant|\/)$/.test(path) ? path : fallback;
}

export function loginReturnPath(search) {
  const requested = new URLSearchParams(search).get('next');
  if (requested) return safeShopReturn(requested);
  try { return safeShopReturn(sessionStorage.getItem('mfc_login_return')); } catch { return '/account'; }
}

export function useShopLocation(blocked = false) {
  const [location, setLocation] = useState(() => window.location.pathname + window.location.search);
  useEffect(() => {
    const sync = () => {
      if (blocked) { window.history.pushState({}, '', location); return; }
      setLocation(window.location.pathname + window.location.search);
    };
    const beforeUnload = (event) => { if (blocked) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('popstate', sync);
    window.addEventListener('beforeunload', beforeUnload);
    return () => { window.removeEventListener('popstate', sync); window.removeEventListener('beforeunload', beforeUnload); };
  }, [blocked, location]);
  const navigate = (path) => {
    if (blocked) return;
    if (path === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', path);
    setLocation(path);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };
  return [location, navigate];
}
