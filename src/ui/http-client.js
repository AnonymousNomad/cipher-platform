// Shared by the composer and control deck. Browser code never reads or stores
// the native credential; writes use the existing HttpOnly cookie plus CSRF.
export async function fetchJson(route, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(route, { ...options, signal: controller.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data?.error || 'Request failed');
    return data;
  } finally { if (timer) clearTimeout(timer); }
}

export const jget = route => fetchJson(route);
export async function jpost(route, body, timeoutMs = 30000) {
  const session = await jget('/api/session');
  if (!session.authenticated || !session.csrf) throw new Error('ACCESS_REQUIRED');
  return fetchJson(route, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Cipher-CSRF': session.csrf },
    body: JSON.stringify(body || {}),
  }, timeoutMs);
}
