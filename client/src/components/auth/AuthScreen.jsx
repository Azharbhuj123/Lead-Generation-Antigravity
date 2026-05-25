import { useState } from 'react';
import Icon from '../ui/Icon';
import Spinner from '../ui/Spinner';
import { useAuth } from '../../context/AuthContext';

export default function AuthScreen() {
  const { login, signup, authError, setAuthError, loading: sessionLoading } =
    useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [workspaceName, setWorkspaceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setLocalError(null);
    setAuthError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await login({ email, password });
      } else {
        await signup({ email, password, name, workspaceName });
      }
    } catch (err) {
      setLocalError(err.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const error = localError || authError;

  if (sessionLoading) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <Spinner size={28} />
          <p className="auth-hint">Loading your session…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="logo-icon" aria-hidden="true">
            <Icon name="activity" size={22} />
          </div>
          <div>
            <h1 className="auth-title">Growth OS</h1>
            <p className="auth-sub">
              Sign in to manage leads, offers, and workspaces
            </p>
          </div>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            onClick={() => setMode('login')}
          >
            Log in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => setMode('signup')}
          >
            Sign up
          </button>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && (
            <>
              <label className="auth-label">
                Your name
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder="Alex"
                />
              </label>
              <label className="auth-label">
                Workspace name
                <input
                  type="text"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="My agency workspace"
                />
              </label>
            </>
          )}
          <label className="auth-label">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              placeholder="you@company.com"
            />
          </label>
          <label className="auth-label">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              placeholder="At least 8 characters"
            />
          </label>
          <button type="submit" className="auth-submit" disabled={busy}>
            {busy ? (
              <>
                <Spinner size={18} />
                <span>Please wait…</span>
              </>
            ) : mode === 'login' ? (
              'Log in'
            ) : (
              'Create account'
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
