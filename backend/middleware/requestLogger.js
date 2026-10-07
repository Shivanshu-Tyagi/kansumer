const SENSITIVE_KEYS = new Set([
  'password', 'newpassword', 'currentpassword', 'confirmpassword',
  'token', 'accesstoken', 'refreshtoken', 'authorization',
  'accountnumber', 'ifsc', 'pan', 'businesspan', 'gstin', 'din', 'cin',
]);

const redact = (value, depth = 0) => {
  if (value === null || typeof value !== 'object' || depth > 4) return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    out[key] = SENSITIVE_KEYS.has(key.toLowerCase()) ? '[REDACTED]' : redact(val, depth + 1);
  }
  return out;
};

const requestLogger = (req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const timestamp = new Date().toISOString();

    let log = `${timestamp} | ${req.method} ${req.originalUrl} | ${res.statusCode} | ${duration}ms`;

    // Request bodies are only logged when explicitly enabled, never for auth
    // routes, and always with credentials / financial identifiers redacted.
    const isAuthRoute = req.originalUrl.startsWith('/api/auth');
    const hasBody = ['POST', 'PUT', 'PATCH'].includes(req.method);
    if (hasBody && !isAuthRoute && process.env.LOG_REQUEST_BODIES === 'true') {
      try {
        log += ` | Body: ${JSON.stringify(redact(req.body)).substring(0, 200)}`;
      } catch (_) {
        /* non-serialisable body */
      }
    }

    if (res.statusCode >= 400) {
      console.error(log);
    } else {
      console.log(log);
    }
  });

  next();
};

module.exports = requestLogger;
