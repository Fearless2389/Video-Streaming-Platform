import axios from 'axios';

const TOKEN_KEY = 'vp_access_token';
const REFRESH_KEY = 'vp_refresh_token';

export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}
export function setTokens({ accessToken, refreshToken }) {
  if (accessToken) localStorage.setItem(TOKEN_KEY, accessToken);
  if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
}
export function clearTokens() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

export const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const tok = getAccessToken();
  if (tok && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${tok}`;
  }
  return config;
});

let refreshPromise = null;

async function refreshAccessToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error('No refresh token');
  const { data } = await axios.post('/api/auth/refresh-token', { refreshToken });
  setTokens(data);
  return data.accessToken;
}

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config || {};
    const status = error.response?.status;
    if (status === 401 && !original._retry && getRefreshToken() && !original.url?.includes('/auth/')) {
      original._retry = true;
      try {
        if (!refreshPromise) refreshPromise = refreshAccessToken().finally(() => (refreshPromise = null));
        const newToken = await refreshPromise;
        original.headers.Authorization = `Bearer ${newToken}`;
        return api.request(original);
      } catch (e) {
        clearTokens();
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('vp:logout'));
      }
    }
    return Promise.reject(error);
  },
);

// Raw axios for chunk uploads (octet-stream)
export const apiRaw = axios.create({ baseURL: '/api' });
apiRaw.interceptors.request.use((config) => {
  const tok = getAccessToken();
  if (tok) config.headers.Authorization = `Bearer ${tok}`;
  return config;
});
