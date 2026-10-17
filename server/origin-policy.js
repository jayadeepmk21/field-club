function normalizeOrigin(value, setting) {
  if (typeof value !== 'string') throw new Error(`${setting} must contain HTTP or HTTPS origins.`);
  const text = value.trim();
  let parsed;
  try { parsed = new URL(text); } catch { throw new Error(`${setting} contains an invalid origin.`); }
  if (!/^https?:\/\//i.test(text) || !['http:', 'https:'].includes(parsed.protocol)
    || parsed.hostname.includes('*') || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) {
    throw new Error(`${setting} must contain only HTTP or HTTPS origins, without credentials, paths, queries or fragments.`);
  }
  return parsed.origin;
}

export function createOriginPolicy({ clientOrigins = '', publicServerUrl = '' } = {}) {
  if (typeof clientOrigins !== 'string') throw new Error('CLIENT_ORIGINS must be a comma-separated list of origins.');
  const allowed = new Set(clientOrigins.split(',').filter(value => value.trim()).map(value => normalizeOrigin(value, 'CLIENT_ORIGINS')));
  if (publicServerUrl) allowed.add(normalizeOrigin(publicServerUrl, 'PUBLIC_GAME_SERVER_URL'));

  function accepts(request) {
    const origin = request.headers.origin;
    // Native clients have no Origin; browser origins, including opaque "null", are checked.
    if (origin === undefined) return true;
    let normalized;
    try { normalized = normalizeOrigin(origin, 'Origin'); } catch { return false; }
    if (allowed.has(normalized)) return true;
    const host = request.headers.host;
    if (typeof host !== 'string') return false;
    try {
      const sameOrigin = normalizeOrigin(`${request.socket?.encrypted ? 'https' : 'http'}://${host}`, 'Host');
      return normalized === sameOrigin;
    } catch { return false; }
  }

  return {
    accepts,
    socketOptions: {
      allowRequest: (request, callback) => callback(null, accepts(request)),
      // The delegate runs for every polling request and WebSocket handshake, not just connection setup.
      cors: (request, callback) => {
        if (!accepts(request)) return callback(new Error('Origin not allowed.'));
        callback(null, { origin: request.headers.origin || false, methods: ['GET', 'POST'] });
      },
    },
  };
}
