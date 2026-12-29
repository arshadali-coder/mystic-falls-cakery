import React from 'react';
import './BakeryBrand.css';

export function BakeryIcon({ name, ...props }) {
  const paths = {
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
    location: <><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    person: <><circle cx="12" cy="8" r="3.5" /><path d="M5 21v-2a7 7 0 0 1 14 0v2H5Z" /></>,
    bag: <><path d="M5 7h14l1 14H4L5 7Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></>,
    left: <path d="m14 6-6 6 6 6" />,
    right: <path d="m9 6 6 6-6 6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    grid: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 6v6l4 3" /></>,
    phone: <path d="m8 3 2 5-3 2a15 15 0 0 0 7 7l2-3 5 2v4c0 1-1 2-2 2C9 21 3 15 2 5c0-1 1-2 2-2h4Z" />,
    delivery: <><circle cx="5" cy="18" r="3" /><circle cx="19" cy="18" r="3" /><path d="M5 18h9l3-10h-4M16 4h3l2 10M4 10h7v5H4z" /></>,
    gift: <><path d="M4 11v10h16V11M12 7v14" /><rect x="2" y="7" width="20" height="4" rx="1" /><path d="M12 7C2 7 6-2 12 7Zm0 0c10 0 6-9 0 0Z" /></>,
    tree: <><path d="m12 2-5 6h3l-5 6h4l-5 6h16l-5-6h4l-5-6h3l-5-6ZM12 20v3" /></>,
    cake: <><path d="M4 11h16v10H4zM4 15c2 3 4-3 6 0s4-3 6 0 4 0 4 0M8 11V7m8 4V7m-4 4V6M8 4v1m4-3v1m4 1v1M2 21h20" /></>,
    bow: <><path d="M10 10 3 5v14l7-5m4-4 7-5v14l-7-5" /><rect x="9" y="9" width="6" height="6" rx="2" /></>,
    heart: <path d="M12 21 3.5 12.5C-3 5 7-2 12 6c5-8 15-1 8.5 6.5L12 21Z" />,
    cupcake: <><path d="m6 13 2 9h8l2-9M9 16l1 4m5-4-1 4M5 13a4 4 0 0 1-1-7 5 5 0 0 1 9-3 5 5 0 0 1 7 6 3 3 0 0 1-1 4H5Z" /></>,
    waffle: <><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M9 4v16m6-16v16M4 9h16M4 15h16" /></>,
    jar: <><rect x="6" y="2" width="12" height="4" rx="1" /><path d="M7 6v3l-2 2v10h14V11l-2-2V6M8 14l2-2 2 2 2-2 2 2" /></>,
    dessert: <><path d="M3 11h18c0 5-4 8-9 8s-9-3-9-8ZM12 19v3M7 22h10M6 11V8a6 6 0 0 1 12 0v3M12 2V1" /></>,
    chef: <><path d="M6 13a5 5 0 1 1 2-9 5 5 0 0 1 8 0 5 5 0 1 1 2 9v8H6v-8ZM6 17h12M10 8v5m4-5v5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="17" rx="2" /><path d="M7 2v6m10-6v6M3 11h18M7 15h1m4 0h1m4 0h1M7 18h1m4 0h1m4 0h1" /></>,
    instagram: <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></>,
    facebook: <path d="M14 22V12h4l1-4h-5V6c0-2 1-3 5-2V1C12-1 9 2 9 6v2H6v4h3v10" />,
    youtube: <><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 6 3-6 3V9Z" /></>,
  };
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.cake}</svg>;
}

export function BakeryWordmark({ name, logoUrl }) {
  return <>{logoUrl ? <img className="mfc-brand-seal mfc-custom-logo" src={logoUrl} alt="" /> : <span className="mfc-brand-seal" aria-hidden="true" />}<span className="mfc-brand-copy"><span className="mfc-brand-name">{name}</span><span className="mfc-brand-tagline"><span aria-hidden="true">❧</span> Artisan cakes &amp; desserts <span aria-hidden="true">❧</span></span></span></>;
}

export function BakeryWave({ className = '' }) {
  return <svg className={`mfc-wave ${className}`} viewBox="0 0 1440 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 Q120 -8 240 22T480 22T720 22T960 22T1200 22T1440 22V40H0Z" fill="currentColor" /><path d="M0 22 Q120 -8 240 22T480 22T720 22T960 22T1200 22T1440 22" fill="none" stroke="#dfb359" strokeWidth="3" /></svg>;
}

export const categoryIcons = {
  'christmas-special': 'tree', 'gift-hampers': 'gift', 'mfc-designer-cakes': 'cake',
  'regular-cakes': 'cake', 'father-s-day': 'bow', 'mother-s-day': 'heart',
  pastries: 'cupcake', waffles: 'waffle', 'jar-cakes': 'jar', desserts: 'dessert', cookies: 'chef',
};
