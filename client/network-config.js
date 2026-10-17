export function createGameConnectionConfig(serverUrl = '') {
  let url;
  if (typeof serverUrl !== 'string') throw new Error('VITE_GAME_SERVER_URL must be an HTTP or HTTPS origin.');
  const value = serverUrl.trim();
  if (value) {
    let parsed;
    try { parsed = new URL(value); } catch { throw new Error('VITE_GAME_SERVER_URL must be an HTTP or HTTPS origin.'); }
    if (!/^https?:\/\//i.test(value) || !['http:', 'https:'].includes(parsed.protocol)
      || parsed.hostname.includes('*') || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
      throw new Error('VITE_GAME_SERVER_URL must contain only an HTTP or HTTPS origin, without credentials, paths, queries or fragments.');
    }
    url = parsed.origin;
  }
  return { url, options: { reconnection: true, timeout: 10000 } };
}
