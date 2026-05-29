import https from 'node:https';
import http from 'node:http';
import { URL } from 'node:url';

const TLS_ERROR_CODES = new Set([
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'CERT_HAS_EXPIRED',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

let tlsRelaxedWarned = false;

function tlsInsecureEnabled() {
  const v = String(process.env.EXTERNAL_FETCH_INSECURE_TLS || '').toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

function isTlsVerifyError(err) {
  const code = err?.cause?.code || err?.code;
  return TLS_ERROR_CODES.has(code);
}

function warnTlsRelaxed() {
  if (tlsRelaxedWarned) return;
  tlsRelaxedWarned = true;
  console.warn(
    '[externalFetch] Outbound HTTPS failed certificate verification. Retrying with relaxed TLS. ' +
      'Install your system/company root CA or set EXTERNAL_FETCH_INSECURE_TLS=true in backend-node/.env.'
  );
}

function requestOnce(url, options, rejectUnauthorized) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const isHttps = parsed.protocol === 'https:';
    const lib = isHttps ? https : http;
    const body = options.body;
    const headers = { ...(options.headers || {}) };

    if (body && !headers['Content-Length']) {
      headers['Content-Length'] = Buffer.byteLength(body);
    }

    const req = lib.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method: options.method || 'GET',
        headers,
        rejectUnauthorized: isHttps ? rejectUnauthorized : undefined,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            statusText: res.statusMessage,
            headers: res.headers,
            async json() {
              if (!text) return {};
              try {
                return JSON.parse(text);
              } catch (e) {
                throw new Error(`Invalid JSON response (${res.statusCode})`);
              }
            },
            async text() {
              return text;
            },
          });
        });
      }
    );

    req.on('error', (err) => {
      reject(err);
    });

    if (options.signal) {
      const onAbort = () => {
        req.destroy();
        reject(new DOMException('The operation was aborted.', 'AbortError'));
      };
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    if (body) req.write(body);
    req.end();
  });
}

/**
 * Outbound fetch for third-party APIs. Retries once with relaxed TLS on common Windows/corporate CA issues.
 */
export async function externalFetch(url, options = {}) {
  const insecure = tlsInsecureEnabled();
  const init = {
    method: options.method || 'GET',
    headers: options.headers,
    body: options.body,
    signal: options.signal,
  };

  if (insecure) {
    return requestOnce(url, init, false);
  }

  try {
    return await requestOnce(url, init, true);
  } catch (err) {
    if (!isTlsVerifyError(err)) throw err;
    warnTlsRelaxed();
    return requestOnce(url, init, false);
  }
}
