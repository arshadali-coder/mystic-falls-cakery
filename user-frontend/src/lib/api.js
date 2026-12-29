const API_BASE_URL = (process.env.REACT_APP_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest(path, { method = 'GET', body, accessToken } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the ordering server right now. Please check your connection and try again. Your cart is safe.',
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
    throw new ApiError(
      data?.error || `Request failed (${response.status}). Please try again.`,
      {
        status: response.status,
        code: data?.code || 'HTTP_ERROR',
        details: data?.details || null,
      }
    );
  }

  return data;
}

export function createOrder(payload, accessToken) {
  return apiRequest('/api/orders', {
    method: 'POST',
    body: payload,
    accessToken,
  });
}

export function verifyPayment(payload, accessToken) {
  return apiRequest('/api/payments/verify', {
    method: 'POST',
    body: payload,
    accessToken,
  });
}

export function fetchMyOrders(accessToken) {
  return apiRequest('/api/orders/me', {
    method: 'GET',
    accessToken,
  });
}

export { API_BASE_URL };

export async function fetchCatalog() {
  const data = await apiRequest('/api/catalog');
  const imageUrl = (url) => typeof url === 'string' && url.startsWith('/uploads/') ? `${API_BASE_URL}${url}` : url;
  return {
    ...data,
    outlet: { ...data.outlet, logoUrl: imageUrl(data.outlet.logoUrl), heroImage: imageUrl(data.outlet.heroImage) },
    content: data.content ? { ...data.content, heroImage: imageUrl(data.content.heroImage) } : {},
    items: data.items.map((item) => ({ ...item, image: imageUrl(item.image) })),
    categories: data.categories.map((category) => ({ ...category, image: imageUrl(category.image) })),
  };
}
