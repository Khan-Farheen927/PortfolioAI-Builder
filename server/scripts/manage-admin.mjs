#!/usr/bin/env node
/**
 * Secure operator CLI for managing PortiAI ADMIN privileges.
 *
 * Examples:
 *   node scripts/manage-admin.mjs --list
 *   node scripts/manage-admin.mjs --grant --email admin@yourdomain.com
 *   node scripts/manage-admin.mjs --revoke --email admin@yourdomain.com
 *   ADMIN_BOOTSTRAP_PASSWORD="YourStrongPassword123!" node scripts/manage-admin.mjs --create --email admin@yourdomain.com --name "Platform Admin"
 *
 * Never embeds default or hardcoded passwords.
 */
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { isStrongAdminPassword } from '../src/services/adminBootstrapService.js';

const args = process.argv.slice(2);
const flag = (name) => {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 ? args[idx + 1] : undefined;
};
const has = (name) => args.includes(`--${name}`);

await connectDatabase();

try {
  if (has('list')) {
    const admins = await User.find({ role: 'ADMIN' }).select('name email role accountStatus createdAt lastLoginAt');
    if (!admins.length) {
      console.log('No ADMIN accounts configured yet.');
    } else {
      for (const a of admins) {
        console.log(
          `${a.email.padEnd(36)} role=${a.role} status=${a.accountStatus} lastLogin=${a.lastLoginAt?.toISOString() || 'never'}`
        );
      }
    }
    process.exit(0);
  }

  const email = String(flag('email') || '').trim().toLowerCase();
  if (!email) {
    console.error(
      'Usage:\n' +
        '  npm run admin -- --list\n' +
        '  npm run admin -- --grant --email <email>\n' +
        '  npm run admin -- --revoke --email <email>\n' +
        '  ADMIN_BOOTSTRAP_PASSWORD="..." npm run admin -- --create --email <email> [--name "Admin Name"]'
    );
    process.exit(1);
  }

  if (has('create')) {
    const password = process.env.ADMIN_BOOTSTRAP_PASSWORD || '';
    if (!isStrongAdminPassword(password)) {
      console.error(
        'Set ADMIN_BOOTSTRAP_PASSWORD in the environment (12–72 chars with letters and numbers) before running --create.'
      );
      process.exit(1);
    }
    const existing = await User.findOne({ email });
    if (existing) {
      console.error(`Account ${email} already exists. Use --grant --email ${email} instead.`);
      process.exit(1);
    }
    const name = String(flag('name') || 'PortiAI Administrator').trim().slice(0, 80);
    const passwordHash = await bcrypt.hash(password, 12);
    await User.create({
      name,
      email,
      passwordHash,
      role: 'ADMIN',
      accountStatus: 'active',
    });
    console.log(`Created ADMIN account for ${email}.`);
    process.exit(0);
  }

  const user = await User.findOne({ email }).select('+tokenVersion');
  if (!user) {
    console.error(`No account found for ${email}.`);
    process.exit(1);
  }

  if (has('grant')) {
    user.role = 'ADMIN';
    user.accountStatus = 'active';
    user.suspendedReason = '';
    await user.save();
    console.log(`${email} now has role=ADMIN.`);
  } else if (has('revoke')) {
    const otherAdmins = await User.countDocuments({
      _id: { $ne: user._id },
      role: 'ADMIN',
      accountStatus: 'active',
    });
    if (otherAdmins === 0) {
      console.error('Cannot revoke the last active ADMIN account. Promote another admin first.');
      process.exit(1);
    }
    user.role = 'USER';
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();
    console.log(`${email} has been reverted to role=USER.`);
  } else {
    console.error('Specify one of --list, --grant, --revoke, or --create.');
    process.exit(1);
  }
} finally {
  await disconnectDatabase();
}
