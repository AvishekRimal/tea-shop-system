const dotenv = require('dotenv');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');

dotenv.config();

/**
 * Seeds a default Admin account if no Admin user currently exists.
 * Credentials can be customized via ADMIN_NAME, ADMIN_EMAIL, ADMIN_PHONE, and ADMIN_PASSWORD.
 */
async function seedAdmin() {
  const name = (process.env.ADMIN_NAME || 'Admin').trim();
  const email = (process.env.ADMIN_EMAIL || 'admin@teashop.com').trim().toLowerCase();
  const phone = (process.env.ADMIN_PHONE || '9800000000').trim();
  const password = process.env.ADMIN_PASSWORD || 'admin123';

  if (password.length < 6) {
    throw new Error('ADMIN_PASSWORD must be at least 6 characters long.');
  }

  await mongoose.connect(process.env.MONGO_URI);

  const existingAdmin = await User.findOne({ role: 'Admin' });
  if (existingAdmin) {
    console.log(`Admin account already exists: ${existingAdmin.email}`);
    return;
  }

  const existingEmail = await User.findOne({ email });
  if (existingEmail) {
    throw new Error(`A non-Admin user already exists with email ${email}. Set ADMIN_EMAIL to another email.`);
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const admin = new User({
    name,
    email,
    phone,
    password: hashedPassword,
    role: 'Admin',
  });

  await admin.save();
  console.log(`Admin account created successfully.`);
  console.log(`Email: ${email}`);
  console.log(`Password: ${password}`);
}

seedAdmin()
  .catch((err) => {
    console.error('Failed to seed Admin:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
