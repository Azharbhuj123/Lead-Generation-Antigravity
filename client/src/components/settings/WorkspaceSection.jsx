import { useCallback, useEffect, useState } from 'react';
import Icon from '../ui/Icon';
import Spinner from '../ui/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';

export default function WorkspaceSection() {
  const {
    user,
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    switchWorkspace,
    createNewWorkspace,
    joinByCode,
    refreshMembers,
    inviteMember,
    removeWorkspaceMember,
    logout,
  } = useAuth();
  const { refreshWorkspace, refreshSettings } = useApp();

  const [members, setMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null);

  const canManage =
    activeWorkspace?.role === 'owner' || activeWorkspace?.role === 'admin';

  const loadMembers = useCallback(async () => {
    if (!activeWorkspaceId) return;
    setMembersLoading(true);
    try {
      const data = await refreshMembers(activeWorkspaceId);
      setMembers(data.members ?? []);
    } catch (e) {
      setMessage(e.message);
    } finally {
      setMembersLoading(false);
    }
  }, [activeWorkspaceId, refreshMembers]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const afterWorkspaceChange = async () => {
    await Promise.all([refreshWorkspace(), refreshSettings()]);
  };

  const handleSwitch = async (wsId) => {
    if (wsId === activeWorkspaceId) return;
    setBusy('switch');
    setMessage(null);
    try {
      await switchWorkspace(wsId);
      await afterWorkspaceChange();
      setMessage('Workspace switched.');
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy('');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setBusy('create');
    setMessage(null);
    try {
      await createNewWorkspace(newWsName.trim());
      setNewWsName('');
      await afterWorkspaceChange();
      setMessage('Workspace created.');
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy('');
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusy('join');
    setMessage(null);
    try {
      await joinByCode(joinCode.trim());
      setJoinCode('');
      await afterWorkspaceChange();
      setMessage('Joined workspace.');
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy('');
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setBusy('invite');
    setMessage(null);
    try {
      await inviteMember(inviteEmail.trim());
      setInviteEmail('');
      await loadMembers();
      setMessage('Member added.');
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy('');
    }
  };

  const handleRemove = async (memberId) => {
    if (!window.confirm('Remove this member from the workspace?')) return;
    setBusy('remove');
    try {
      await removeWorkspaceMember(memberId);
      await loadMembers();
      setMessage('Member removed.');
    } catch (e) {
      setMessage(e.message);
    } finally {
      setBusy('');
    }
  };

  return (
    <section className="settings-section workspace-section">
      <h2 className="settings-section-title">
        <Icon name="users" size={18} />
        Account & workspaces
      </h2>
      <p className="settings-hint">
        Signed in as <strong>{user?.email}</strong>
        {user?.name ? ` (${user.name})` : ''}. Each workspace has its own
        leads, offers, outreach, and settings.
      </p>

      {message && (
        <p className="settings-flash" role="status">
          {message}
        </p>
      )}

      <div className="workspace-block">
        <h3>Active workspace</h3>
        {activeWorkspace ? (
          <div className="workspace-active-card">
            <div>
              <strong>{activeWorkspace.name}</strong>
              <span className="workspace-role">{activeWorkspace.role}</span>
            </div>
            <div className="workspace-code">
              Invite code:{' '}
              <code>{activeWorkspace.invite_code}</code>
            </div>
          </div>
        ) : (
          <p className="settings-hint">No workspace selected.</p>
        )}

        <ul className="workspace-list">
          {workspaces.map((ws) => (
            <li key={ws.id}>
              <button
                type="button"
                className={`workspace-pill ${
                  ws.id === activeWorkspaceId ? 'active' : ''
                }`}
                onClick={() => handleSwitch(ws.id)}
                disabled={busy === 'switch'}
              >
                <span>{ws.name}</span>
                <span className="workspace-pill-meta">{ws.role}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <form className="workspace-form" onSubmit={handleCreate}>
        <h3>Create workspace</h3>
        <div className="workspace-form-row">
          <input
            type="text"
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="New workspace name"
          />
          <button type="submit" disabled={busy === 'create' || !newWsName.trim()}>
            Create
          </button>
        </div>
      </form>

      <form className="workspace-form" onSubmit={handleJoin}>
        <h3>Join with code</h3>
        <div className="workspace-form-row">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="ABCD1234"
            className="workspace-code-input"
          />
          <button type="submit" disabled={busy === 'join' || !joinCode.trim()}>
            Join
          </button>
        </div>
      </form>

      {canManage && activeWorkspaceId && (
        <div className="workspace-members">
          <h3>Members</h3>
          <form className="workspace-form-row" onSubmit={handleInvite}>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="teammate@email.com"
            />
            <button
              type="submit"
              disabled={busy === 'invite' || !inviteEmail.trim()}
            >
              Invite
            </button>
          </form>
          {membersLoading ? (
            <div className="settings-hint-inline">
              <Spinner size={16} />
              <span>Loading members…</span>
            </div>
          ) : (
            <ul className="member-list">
              {members.map((m) => (
                <li key={m.id}>
                  <div>
                    <strong>{m.name || m.email}</strong>
                    <span className="member-email">{m.email}</span>
                    <span className="workspace-role">{m.role}</span>
                  </div>
                  {m.id !== user?.id && m.role !== 'owner' && (
                    <button
                      type="button"
                      className="member-remove"
                      onClick={() => handleRemove(m.id)}
                      disabled={busy === 'remove'}
                    >
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button type="button" className="auth-logout-btn" onClick={logout}>
        Log out
      </button>
    </section>
  );
}
