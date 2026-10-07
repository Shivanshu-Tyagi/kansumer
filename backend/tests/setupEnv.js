// Runs before any test file or app module loads (see jest.config.js
// setupFiles) — sets process.env directly rather than via a .env.test file
// so there's no extra file to keep out of source control. dotenv (loaded by
// index.js itself) never overwrites an already-set process.env value, so
// these survive even though index.js still calls require('dotenv').config().
process.env.NODE_ENV = 'test';
// A dedicated database, never the dev one — tests create and delete real
// data. Same local mongod as dev, which is already a single-node replica
// set (see backend/README.md), so transactional code under test (order
// creation, settlement accrual) behaves exactly as it does outside tests.
process.env.MONGODB_URI = process.env.TEST_MONGODB_URI || 'mongodb://localhost:27017/ecommerce_test';
process.env.JWT_SECRET = 'test-only-jwt-secret-do-not-use-in-any-real-environment-000000';
process.env.JWT_REFRESH_SECRET = 'test-only-refresh-secret-do-not-use-in-any-real-env-111111';
process.env.JWT_EXPIRE = '15m';
process.env.JWT_REFRESH_EXPIRE = '7d';
process.env.SETTINGS_ENCRYPTION_KEY = 'test-only-settings-encryption-key-32-chars-min-2222';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.DOCUMENT_URL_TTL = '30m';
