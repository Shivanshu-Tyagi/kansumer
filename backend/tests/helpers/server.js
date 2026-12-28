// Jest setupFilesAfterEnv: runs in every test file. Starts one HTTP server for the file, bound to
// 127.0.0.1 explicitly (see the comment in ./request.js for why supertest's default bind is unsafe).
const http = require('http');
const request = require('./request');

let server;

beforeAll(async () => {
  // The app is required on the first request, so files that never make HTTP calls don't load it
  server = http.createServer((req, res) => require('../../index')(req, res));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  request.setBaseUrl(`http://127.0.0.1:${server.address().port}`);
});

afterAll(async () => {
  if (!server) return;
  request.setBaseUrl(null);
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});
