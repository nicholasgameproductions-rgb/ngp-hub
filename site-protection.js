// Protect first-party pages and their scripts without changing the game or widget embed routes.
export function blockedSiteAsset(pathname) {
  try {
    const path = decodeURIComponent(pathname).toLowerCase();
    return /[\\\0]/.test(path) || path.split('/').some(part => part.startsWith('.') && part.length > 1)
      || /\.(?:map|env|sql|bak|toml|ya?ml|sqlite3?|db|log)(?:\/|$)/.test(path);
  } catch { return true; }
}
export function secureSiteAsset(response) {
  const type = response.headers.get('Content-Type') || '';
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (/javascript|ecmascript|text\/css/i.test(type))
    headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  if (/text\/html/i.test(type)) {
    headers.set('X-Frame-Options', 'SAMEORIGIN');
    if (!headers.has('Content-Security-Policy'))
      headers.set('Content-Security-Policy', "frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
    headers.set('Permissions-Policy', 'payment=(), usb=()');
  }
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
}
