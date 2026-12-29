import { API_BASE_URL } from '../lib/api';
export const adminImage = (url) => url?.startsWith('/uploads/') ? `${API_BASE_URL}${url}` : url || undefined;
export async function adminRequest(path, token, options = {}) {
  const response = await fetch(`${API_BASE_URL}/api/admin${path}`, {
    method: options.method || 'GET',
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(data.error || 'Request failed. Please try again.'); error.status = response.status; throw error; }
  return data;
}
export function downloadJSON(data, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const uid = (prefix = 'id') => `${prefix}_${window.crypto.randomUUID()}`;
export const money = (amount) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount || 0);
export const statusLabel = (value) => String(value || '').replaceAll('_', ' ').replace(/\b\w/g, (s) => s.toUpperCase());
