const supertest = require('supertest');

/**
 * Drop-in replacement for `require('supertest')` in these tests: `request(app).get(...)` works the same.
 *
 * Why it exists: supertest's `request(app)` starts the app with `app.listen(0)`, which binds every
 * interface (`::`) on a random port, then sends the request to `127.0.0.1:<port>`. On macOS another
 * program can already own 127.0.0.1 on that port (editors, language servers and dev tools listen on
 * high localhost ports); the `::` bind still succeeds, and the request reaches that program instead of
 * the app. Tests then fail at random with stray 404s, hangs or a missing `body.data`, in whichever test
 * happened to draw the port.
 *
 * Instead, `./server.js` (a Jest setupFilesAfterEnv file) starts one server per test file, bound to
 * 127.0.0.1 itself, and every request goes there.
 */
let baseUrl = null;

const request = (app) => {
  if (!baseUrl) throw new Error('Test server not started: tests/helpers/server.js must be in jest.config.js setupFilesAfterEnv');
  if (app !== require('../../index')) throw new Error('request(app) only serves the app exported by backend/index.js');
  return supertest(baseUrl);
};

request.setBaseUrl = (url) => {
  baseUrl = url;
};

module.exports = request;
