/* Calls to /api/wardrobe/. */

const BASE = '/api/wardrobe/';
export const LOGIN_URL = `${BASE}login`;
export const DATA_CACHE = 'wardrobe-data-v1';

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const photoUrl = (id, size) => `${BASE}photos/${id}/${size}`;

export async function api(path, { method = 'GET', body } = {}) {
  const options = { method, redirect: 'manual', headers: { 'X-Requested-With': 'XMLHttpRequest' } };
  if (body instanceof FormData) options.body = body;
  else if (body) {
    options.body = JSON.stringify(body);
    options.headers['content-type'] = 'application/json';
  }
  let response;
  try {
    response = await fetch(BASE + path, options);
  } catch {
    throw new ApiError('offline', 'No connection. Check your internet and try again.');
  }
  // Access answers an expired session with a redirect to its sign-in page
  if (response.type === 'opaqueredirect' || response.status === 401) throw new ApiError('signed_out', 'Your session has ended. Sign in again.');
  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError('server_error', 'The wardrobe service did not answer properly. Try again.');
  }
  if (!response.ok) throw new ApiError(data.error?.code || 'server_error', data.error?.message || 'Something went wrong. Try again.');
  return { ...data, fromCache: response.headers.has('x-from-cache') };
}
