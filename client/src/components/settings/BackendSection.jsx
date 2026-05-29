import { useCallback, useEffect, useState } from 'react';
import {
  BACKENDS,
  getBackendMeta,
  getBackendType,
  setBackendType,
} from '../../services/apiConfig';
import { checkHealth } from '../../services/api';
import AlertBanner from '../ui/AlertBanner';

export default function BackendSection() {
  const [backend, setBackend] = useState(getBackendType);
  const [health, setHealth] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(null);

  const probe = useCallback(async (type) => {
    setChecking(true);
    setError(null);
    try {
      const prev = getBackendType();
      if (type !== prev) setBackendType(type);
      const h = await checkHealth();
      setHealth(h);
      if (type !== prev) setBackendType(prev);
    } catch (e) {
      setError(e.message);
      setHealth(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    probe(backend);
  }, [backend, probe]);

  useEffect(() => {
    const onChange = (e) => setBackend(e.detail || getBackendType());
    window.addEventListener('growth-os-backend-changed', onChange);
    return () => window.removeEventListener('growth-os-backend-changed', onChange);
  }, []);

  function handleSelect(type) {
    if (type === backend) return;
    setBackendType(type);
    setBackend(type);
    window.location.reload();
  }

  const meta = BACKENDS[backend] || getBackendMeta();

  return (
    <section className="settings-section" id="backend-api">
      <h3 className="settings-section-title">API backend</h3>
      <p className="settings-section-desc">
        Python and Node share the same PostgreSQL database. Switch which server handles API
        requests. Scrape and AI on Node still use the Python worker in the background.
      </p>

      <div className="backend-switcher" role="radiogroup" aria-label="API backend">
        {Object.values(BACKENDS).map((b) => (
          <label
            key={b.id}
            className={`backend-option${backend === b.id ? ' is-active' : ''}`}
          >
            <input
              type="radio"
              name="api-backend"
              value={b.id}
              checked={backend === b.id}
              onChange={() => handleSelect(b.id)}
            />
            <span className="backend-option-label">{b.label}</span>
            <span className="backend-option-port">localhost:{b.port}</span>
            <span className="backend-option-desc">{b.description}</span>
          </label>
        ))}
      </div>

      {error && (
        <AlertBanner
          type="error"
          message={`Could not reach ${meta.label}: ${error}`}
        />
      )}

      {health && !error && (
        <p className="settings-hint mt-2">
          {checking ? 'Checking…' : (
            <>
              Connected — API {health.status || 'ok'}
              {health.backend ? ` (${health.backend})` : ''}
              {health.scraper_ready === false && health.scraper_hint
                ? ` · Scraper: ${health.scraper_hint}`
                : ''}
            </>
          )}
        </p>
      )}
    </section>
  );
}
