export const BACKEND_URL = 'https://site-de-orienta-o-profissional-1.onrender.com/api';

export function getAuthToken() {
  return localStorage.getItem('authToken') || '';
}

export function getUserEmail() {
  return localStorage.getItem('userEmail') || '';
}

export function setAuthSession(email, token) {
  if (email) localStorage.setItem('userEmail', email);
  if (token) localStorage.setItem('authToken', token);
}

export function clearAuthSession() {
  localStorage.removeItem('userEmail');
  localStorage.removeItem('authToken');
}

export function getAuthHeaders(extra = {}) {
  const token = getAuthToken();
  return {
    ...extra,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function authFetch(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = getAuthHeaders(
    isFormData ? (options.headers || {}) : { 'Content-Type': 'application/json', ...(options.headers || {}) }
  );

  const response = await fetch(`${BACKEND_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearAuthSession();
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    throw new Error('Sessão expirada. Faça login novamente.');
  }

  return response;
}
