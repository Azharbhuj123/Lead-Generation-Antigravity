import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  addMember,
  createWorkspace,
  fetchMe,
  joinWorkspace,
  login as loginApi,
  removeMember,
  setActiveWorkspace,
  signup as signupApi,
  fetchMembers,
} from '../services/authApi';
import { clearApiAuth, setApiAuth } from '../services/api';

const TOKEN_KEY = 'growth_os_token';
const WORKSPACE_KEY = 'growth_os_workspace_id';

const AuthContext = createContext(null);

function pickWorkspaceId(user, workspaces) {
  const stored = localStorage.getItem(WORKSPACE_KEY);
  if (stored) {
    const id = Number(stored);
    if (workspaces.some((w) => w.id === id)) return id;
  }
  return user?.active_workspace_id || workspaces[0]?.id || null;
}

function applySession(token, wsId) {
  setApiAuth(token, wsId);
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  if (wsId != null) localStorage.setItem(WORKSPACE_KEY, String(wsId));
  else localStorage.removeItem(WORKSPACE_KEY);
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));
  const [authError, setAuthError] = useState(null);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || null,
    [workspaces, activeWorkspaceId]
  );

  const loadSession = useCallback(async (accessToken) => {
    const data = await fetchMe(accessToken);
    const ws = data.workspaces ?? [];
    const wsId = pickWorkspaceId(data.user, ws);
    applySession(accessToken, wsId);
    setToken(accessToken);
    setUser(data.user);
    setWorkspaces(ws);
    setActiveWorkspaceId(wsId);
    return data;
  }, []);

  useEffect(() => {
    if (!token) {
      clearApiAuth();
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setAuthError(null);
      try {
        if (!cancelled) await loadSession(token);
      } catch (e) {
        if (!cancelled) {
          applySession(null, null);
          setToken(null);
          setUser(null);
          setWorkspaces([]);
          setActiveWorkspaceId(null);
          setAuthError(e.message || 'Session expired. Please log in again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, loadSession]);

  const handleAuthResponse = useCallback(async (data) => {
    const accessToken = data.access_token;
    if (!accessToken) throw new Error('No access token returned');
    await loadSession(accessToken);
  }, [loadSession]);

  const signup = useCallback(
    async ({ email, password, name, workspaceName }) => {
      setAuthError(null);
      const data = await signupApi({ email, password, name, workspaceName });
      await handleAuthResponse(data);
      return data;
    },
    [handleAuthResponse]
  );

  const login = useCallback(
    async ({ email, password }) => {
      setAuthError(null);
      const data = await loginApi({ email, password });
      await handleAuthResponse(data);
      return data;
    },
    [handleAuthResponse]
  );

  const logout = useCallback(() => {
    applySession(null, null);
    setToken(null);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceId(null);
    setAuthError(null);
  }, []);

  const switchWorkspace = useCallback(
    async (workspaceId) => {
      if (!token) return;
      const data = await setActiveWorkspace(token, workspaceId);
      const wsId = data.active_workspace_id || workspaceId;
      applySession(token, wsId);
      setUser(data.user);
      setWorkspaces(data.workspaces ?? []);
      setActiveWorkspaceId(wsId);
      return data;
    },
    [token]
  );

  const createNewWorkspace = useCallback(
    async (name) => {
      if (!token) return;
      const data = await createWorkspace(token, name);
      const newToken = data.access_token || token;
      await loadSession(newToken);
      return data;
    },
    [token, loadSession]
  );

  const joinByCode = useCallback(
    async (inviteCode) => {
      if (!token) return;
      const data = await joinWorkspace(token, inviteCode);
      const newToken = data.access_token || token;
      await loadSession(newToken);
      return data;
    },
    [token, loadSession]
  );

  const refreshMembers = useCallback(
    async (workspaceId = activeWorkspaceId) => {
      if (!token || !workspaceId) return { members: [], workspace: null };
      return fetchMembers(token, workspaceId);
    },
    [token, activeWorkspaceId]
  );

  const inviteMember = useCallback(
    async (email, role = 'member') => {
      if (!token || !activeWorkspaceId) return;
      return addMember(token, activeWorkspaceId, email, role);
    },
    [token, activeWorkspaceId]
  );

  const removeWorkspaceMember = useCallback(
    async (memberUserId) => {
      if (!token || !activeWorkspaceId) return;
      return removeMember(token, activeWorkspaceId, memberUserId);
    },
    [token, activeWorkspaceId]
  );

  const value = useMemo(
    () => ({
      token,
      user,
      workspaces,
      activeWorkspaceId,
      activeWorkspace,
      loading,
      authError,
      isAuthenticated: Boolean(token && user),
      signup,
      login,
      logout,
      switchWorkspace,
      createNewWorkspace,
      joinByCode,
      refreshMembers,
      inviteMember,
      removeWorkspaceMember,
      setAuthError,
    }),
    [
      token,
      user,
      workspaces,
      activeWorkspaceId,
      activeWorkspace,
      loading,
      authError,
      signup,
      login,
      logout,
      switchWorkspace,
      createNewWorkspace,
      joinByCode,
      refreshMembers,
      inviteMember,
      removeWorkspaceMember,
    ]
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
