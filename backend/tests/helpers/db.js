const mongoose = require('mongoose');

const connect = async () => {
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(process.env.MONGODB_URI);
  }
  // The test database outlives test runs, so it can still carry indexes the schema no longer has
  await require('../../config/migrations').allowManyBrandsPerSeller();
};

/** Wipes every collection between test files (and, within a file, between tests that need isolation) — cheaper and more honest than mocking the database. */
const clearDatabase = async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
};

const disconnect = async () => {
  await mongoose.connection.close();
};

module.exports = { connect, clearDatabase, disconnect };
