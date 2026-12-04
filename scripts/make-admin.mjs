// Turns an existing account into an admin.
//
// Nobody can sign up as admin (the sign-up form only offers patient and
// donor), so the first admin is made here, on the computer that has the
// database connection string.
//
//   1. Sign up normally on the website with the email you want to use.
//   2. node scripts/make-admin.mjs you@example.com
//   3. Sign out and sign in again. You now see the admin dashboard.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const fromBackend = createRequire(path.join(repo, 'backend/package.json'));
const mongoose = fromBackend('mongoose');
fromBackend('dotenv').config({ path: path.join(repo, 'backend/.env'), quiet: true });

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email.includes('@')) {
  console.error('Usage: node scripts/make-admin.mjs <email of an existing account>');
  process.exit(1);
}
if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set. Create backend/.env first (see GETTING_STARTED.md).');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || 'thaiconnect' });
const users = mongoose.connection.db.collection('users');
const user = await users.findOne({ email });

if (!user) {
  console.error(`No account with the email ${email}. Sign up on the website first.`);
} else if (user.role === 'admin') {
  console.log(`${email} is already an admin.`);
} else {
  await users.updateOne({ _id: user._id }, { $set: { role: 'admin' } });
  // End their current sign-ins so the next sign-in picks up the new role.
  await mongoose.connection.db
    .collection('sessions')
    .updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  console.log(`${email} is now an admin (was ${user.role}). Sign in again to open the admin dashboard.`);
}

await mongoose.disconnect();
process.exit(user ? 0 : 1);
