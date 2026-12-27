module.exports = {
  testEnvironment: 'node',
  setupFiles: ['<rootDir>/tests/setupEnv.js'],
  // One test server per file, bound to 127.0.0.1 (see tests/helpers/request.js)
  setupFilesAfterEnv: ['<rootDir>/tests/helpers/server.js'],
  testMatch: ['<rootDir>/tests/**/*.test.js'],
  testTimeout: 20000,
  // Integration tests share one real MongoDB connection per file (see
  // tests/helpers/db.js) — running files in parallel workers each opening
  // their own connection to the same test database works, but running
  // tests *within* a file concurrently would race on shared collections.
  // Jest's default (serial within a file) already gives us that; this just
  // documents why these files intentionally don't use test.concurrent.
  verbose: true,
};
