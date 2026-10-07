/**
 * Validates security-critical environment variables at startup.
 *
 * - Missing secrets / placeholder secrets are always fatal.
 * - Weak secrets and a missing CORS allow-list are fatal in production and
 *   loud warnings in development.
 */
const PLACEHOLDER_SECRETS = new Set([
  'your-super-secret-key-change-in-production',
  'your-refresh-secret-key-change-in-production',
  'secret',
  'changeme',
]);

const MIN_SECRET_LENGTH = 32;

const validateEnv = () => {
  const isProd = process.env.NODE_ENV === 'production';
  const fatal = [];
  const weak = [];

  if (!process.env.MONGODB_URI) fatal.push('MONGODB_URI is not set');

  for (const name of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    const value = process.env[name];
    if (!value) {
      fatal.push(`${name} is not set`);
      continue;
    }
    if (PLACEHOLDER_SECRETS.has(value)) {
      fatal.push(`${name} is still the placeholder value from .env.example`);
    } else if (value.length < MIN_SECRET_LENGTH) {
      weak.push(
        `${name} is only ${value.length} characters long; use at least ${MIN_SECRET_LENGTH} random characters ` +
          '(generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))")',
      );
    }
  }

  if (
    process.env.JWT_SECRET &&
    process.env.JWT_REFRESH_SECRET &&
    process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET
  ) {
    weak.push('JWT_SECRET and JWT_REFRESH_SECRET must be different values');
  }

  if (!process.env.CORS_ORIGIN) {
    weak.push('CORS_ORIGIN is not set; only localhost origins will be accepted');
  }

  if (!process.env.SETTINGS_ENCRYPTION_KEY) {
    weak.push('SETTINGS_ENCRYPTION_KEY is not set; API keys saved in the admin panel will be encrypted with a key derived from JWT_SECRET');
  } else if (process.env.SETTINGS_ENCRYPTION_KEY.length < MIN_SECRET_LENGTH) {
    weak.push(`SETTINGS_ENCRYPTION_KEY should be at least ${MIN_SECRET_LENGTH} random characters`);
  }

  const problems = isProd ? [...fatal, ...weak] : fatal;
  const warnings = isProd ? [] : weak;

  warnings.forEach((w) => console.warn(`[env] WARNING: ${w}`));

  if (problems.length) {
    problems.forEach((e) => console.error(`[env] ERROR: ${e}`));
    console.error('[env] Refusing to start with an insecure configuration.');
    process.exit(1);
  }
};

module.exports = { validateEnv };
