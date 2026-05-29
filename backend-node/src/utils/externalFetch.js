import { Agent, fetch as undiciFetch } from 'undici';

const TLS_ERROR_CODES = new Set([
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'CERT_HAS_EXPIRED',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
]);

const relaxedDispatcher = new Agent({ connect: { rejectUnauthorized: false } });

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

/**
 * Outbound fetch for third-party APIs. Retries once with relaxed TLS on common Windows/corporate CA issues.
 */
export async function externalFetch(url, options = {}) {
  if (tlsInsecureEnabled()) {
    return undiciFetch(url, { ...options, dispatcher: relaxedDispatcher });
  }

  try {
    return await fetch(url, options);
  } catch (err) {
    if (!isTlsVerifyError(err)) throw err;
    warnTlsRelaxed();
    return undiciFetch(url, { ...options, dispatcher: relaxedDispatcher });
  }
}
