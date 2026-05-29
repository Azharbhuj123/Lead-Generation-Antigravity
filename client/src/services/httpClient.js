import axios from 'axios';
import { formatAiErrorMessage } from '../utils/aiErrors';
import { getApiBaseUrl } from './apiConfig';

let authToken = null;
let workspaceId = null;

export function setApiAuth(token, wsId) {
  authToken = token || null;
  workspaceId = wsId != null ? Number(wsId) : null;
}

export function clearApiAuth() {
  authToken = null;
  workspaceId = null;
}

function attachAuth(config) {
  const next = { ...config };
  next.headers = { ...next.headers };
  if (authToken) next.headers.Authorization = `Bearer ${authToken}`;
  if (workspaceId) next.headers['X-Workspace-Id'] = String(workspaceId);
  return next;
}

function formatAxiosError(error) {
  const data = error.response?.data;
  let message =
    data?.detail ||
    data?.message ||
    error.message ||
    `Request failed (${error.response?.status ?? 'network'})`;
  if (typeof message !== 'string') message = JSON.stringify(message);
  return new Error(formatAiErrorMessage(message));
}

export function createApiClient(baseURL) {
  const client = axios.create({
    baseURL,
    headers: { 'Content-Type': 'application/json' },
  });

  client.interceptors.request.use((config) => attachAuth(config));

  client.interceptors.response.use(
    (response) => response.data,
    (error) => Promise.reject(formatAxiosError(error))
  );

  return client;
}

export const apiV1 = createApiClient('');
export const apiV2 = createApiClient('');
export const apiV3 = createApiClient('');
export const authClient = axios.create({
  headers: { 'Content-Type': 'application/json' },
});

authClient.interceptors.request.use((config) => {
  config.baseURL = `${getApiBaseUrl()}/auth`;
  return config;
});

authClient.interceptors.response.use(
  (response) => response.data,
  (error) => Promise.reject(formatAxiosError(error))
);

export function syncApiClients() {
  const base = getApiBaseUrl();
  apiV1.defaults.baseURL = base;
  apiV2.defaults.baseURL = `${base}/v2`;
  apiV3.defaults.baseURL = `${base}/v3`;
}

syncApiClients();
