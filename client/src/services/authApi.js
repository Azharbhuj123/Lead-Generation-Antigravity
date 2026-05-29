import { authClient } from './httpClient';

export async function signup({ email, password, name, workspaceName }) {
  return authClient.post('/signup', {
    email,
    password,
    name,
    workspace_name: workspaceName,
  });
}

export async function login({ email, password }) {
  return authClient.post('/login', { email, password });
}

export async function fetchMe(token) {
  return authClient.get('/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createWorkspace(token, name) {
  return authClient.post('/workspaces', { name }, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function joinWorkspace(token, inviteCode) {
  return authClient.post(
    '/workspaces/join',
    { invite_code: inviteCode },
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

export async function setActiveWorkspace(token, workspaceId) {
  return authClient.patch(
    '/workspaces/active',
    { workspace_id: workspaceId },
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

export async function fetchMembers(token, workspaceId) {
  return authClient.get(`/workspaces/${workspaceId}/members`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Workspace-Id': String(workspaceId),
    },
  });
}

export async function addMember(token, workspaceId, email, role = 'member') {
  return authClient.post(
    `/workspaces/${workspaceId}/members`,
    { email, role },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Workspace-Id': String(workspaceId),
      },
    }
  );
}

export async function removeMember(token, workspaceId, memberUserId) {
  return authClient.delete(`/workspaces/${workspaceId}/members/${memberUserId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Workspace-Id': String(workspaceId),
    },
  });
}
