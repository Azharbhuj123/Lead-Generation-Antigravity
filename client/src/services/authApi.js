import { formatAiErrorMessage } from '../utils/aiErrors';
import { getApiBaseUrl } from './apiConfig';

function authBase() {
  return `${getApiBaseUrl()}/auth`;
}

async function authRequest(path, options = {}) {
  const res = await fetch(`${authBase()}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    let message =
      data?.detail || data?.message || `Request failed (${res.status})`;
    if (typeof message !== 'string') message = JSON.stringify(message);
    throw new Error(formatAiErrorMessage(message));
  }

  return data;
}

export async function signup({ email, password, name, workspaceName }) {
  return authRequest('/signup', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      name,
      workspace_name: workspaceName,
    }),
  });
}

export async function login({ email, password }) {
  return authRequest('/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function fetchMe(token) {
  return authRequest('/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createWorkspace(token, name) {
  return authRequest('/workspaces', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name }),
  });
}

export async function joinWorkspace(token, inviteCode) {
  return authRequest('/workspaces/join', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ invite_code: inviteCode }),
  });
}

export async function setActiveWorkspace(token, workspaceId) {
  return authRequest('/workspaces/active', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ workspace_id: workspaceId }),
  });
}

export async function fetchMembers(token, workspaceId) {
  return authRequest(`/workspaces/${workspaceId}/members`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Workspace-Id': String(workspaceId),
    },
  });
}

export async function addMember(token, workspaceId, email, role = 'member') {
  return authRequest(`/workspaces/${workspaceId}/members`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Workspace-Id': String(workspaceId),
    },
    body: JSON.stringify({ email, role }),
  });
}

export async function removeMember(token, workspaceId, memberUserId) {
  return authRequest(
    `/workspaces/${workspaceId}/members/${memberUserId}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Workspace-Id': String(workspaceId),
      },
    }
  );
}
