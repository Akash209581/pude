const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const db = require('../config/db');
const users = require('../models/userModel');

async function main() {
  const schema = fs.readFileSync(path.join(__dirname, '..', 'config', 'schema.sql'), 'utf8');
  await db.query(schema);

  const username = process.env.EVENT_USER_USERNAME;
  const password = process.env.EVENT_USER_PASSWORD;

  if (!username || !password) {
    throw new Error('EVENT_USER_USERNAME and EVENT_USER_PASSWORD must be set in .env');
  }

  const hash = await bcrypt.hash(password, 12);

  // Ensure only one event_user account is seeded from credentials
  await db.query("DELETE FROM users WHERE role = 'event_user'");
  const user = await users.createEventUser(username, hash);

  console.log(`Event user ready: ${user.username}`);
  await db.pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await db.pool.end();
  process.exit(1);
});
