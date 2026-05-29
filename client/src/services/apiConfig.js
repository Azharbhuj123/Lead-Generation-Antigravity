/** Backend type: python (FastAPI :8001) or node (Express :8002) — same PostgreSQL. */

export const BACKEND_STORAGE_KEY = 'growth_os_backend';

export const BACKENDS = {
  python: {
    id: 'python',
    label: 'Python (FastAPI)',
    port: 8001,
    description: 'Full scraper stack, default backend',
  },
  node: {
    id: 'node',
    label: 'Node.js (Express)',
    port: 8002,
    description: 'Faster API responses; scrape & AI via Python bridge',
  },
};

export function getBackendType() {
  const stored = localStorage.getItem(BACKEND_STORAGE_KEY);
  if (stored === 'python' || stored === 'node') return stored;
  const env = import.meta.env.VITE_BACKEND_TYPE;
  if (env === 'python' || env === 'node') return env;
  return 'python';
}

export function setBackendType(type) {
  if (type !== 'python' && type !== 'node') return;
  localStorage.setItem(BACKEND_STORAGE_KEY, type);
  window.dispatchEvent(new CustomEvent('growth-os-backend-changed', { detail: type }));
}

export function getApiBaseUrl() {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.replace(/\/$/, '');
  }
  const type = getBackendType();
  const port = BACKENDS[type]?.port ?? 8001;
  return `http://localhost:${port}/api`;
}

export function getBackendMeta() {
  const type = getBackendType();
  return { type, ...BACKENDS[type] };
}
