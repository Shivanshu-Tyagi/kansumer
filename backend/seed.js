/**
 * Creates the first admin account.
 *
 * Credentials are read from the environment so no password ever lives in
 * source control:
 *
 *   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='a-strong-password' ADMIN_NAME='Admin' npm run seed
 *
 * (or put those three variables in backend/.env before running `npm run seed`).
 */
const mongoose = require('mongoose');
require('dotenv').config();

const Admin = require('./models/Admin');

const seedAdmin = async () => {
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';
  const name = process.env.ADMIN_NAME || 'Administrator';

  if (!email || !password) {
    console.error('ADMIN_EMAIL and ADMIN_PASSWORD must be set (via .env or the environment).');
    process.exit(1);
  }
  if (password.length < 12) {
    console.error('ADMIN_PASSWORD must be at least 12 characters long.');
    process.exit(1);
  }

  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const existingAdmin = await Admin.findOne({ email });

    if (existingAdmin) {
      console.log(`Admin ${email} already exists`);
    } else {
      // The Admin model hashes the password in its pre-save hook
      await Admin.create({ email, password, name, role: 'superadmin' });
      console.log(`Admin ${email} created successfully`);
    }

    process.exit(0);
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
};

seedAdmin();
