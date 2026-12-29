const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

export class AdminApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR' } = {}) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
  }
}

async function request(path, { method = 'GET', body, accessToken } = {}) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new AdminApiError(
      'Cannot reach the backend API. Confirm user-backend is running and CORS_ORIGINS includes this admin URL.',
      { status: 0, code: 'NETWORK_ERROR' }
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new AdminApiError(data?.error || `Request failed (${response.status})`, {
      status: response.status,
      code: data?.code || 'HTTP_ERROR',
    });
  }

  return data;
}

export function fetchAdminOrders(accessToken, { status = 'all', search = '' } = {}) {
  const params = new URLSearchParams();
  if (status && status !== 'all') params.set('status', status);
  if (search && search.trim()) params.set('search', search.trim());
  const qs = params.toString();
  return request(`/api/admin/orders${qs ? `?${qs}` : ''}`, { accessToken });
}

export function updateAdminOrderStatus(accessToken, orderId, nextStatus) {
  return request(`/api/admin/orders/${orderId}/status`, {
    method: 'PATCH',
    body: { status: nextStatus },
    accessToken,
  });
}

export { API_BASE_URL };
