import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

const BCRYPT_ROUNDS = 12;

export const isStrongAdminPassword = (password) =>
  typeof password === 'string' &&
  password.length >= 12 &&
  password.length <= 72 &&
  /[a-zA-Z]/.test(password) &&
  /[0-9]/.test(password);

/**
 * Optional, environment-driven administrator bootstrap.
 *
 * - Never creates a default admin account or uses a hardcoded password.
 * - When `ADMIN_BOOTSTRAP_EMAIL` is set:
 *     - If that user already exists, ensures `role === 'ADMIN'` and `accountStatus === 'active'`.
 *     - If that user does not exist yet, creates the ADMIN account ONLY if
 *       `ADMIN_BOOTSTRAP_PASSWORD` is also provided and meets the >=12-char
 *       strength requirement.
 */
export const ensureConfiguredAdminBootstrap = async () => {
  const email = env.admin.bootstrapEmail;
  if (!email) return { status: 'skipped' };

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.warn('[admin] ADMIN_BOOTSTRAP_EMAIL is not a valid email address; skipping bootstrap.');
    return { status: 'invalid_email' };
  }

  const existing = await User.findOne({ email });
  if (existing) {
    let changed = false;
    if (existing.role !== 'ADMIN') {
      existing.role = 'ADMIN';
      changed = true;
    }
    if (existing.accountStatus !== 'active') {
      existing.accountStatus = 'active';
      existing.suspendedReason = '';
      changed = true;
    }
    if (changed) {
      await existing.save();
      console.log(`[admin] Promoted existing account ${email} to ADMIN.`);
    }
    return { status: changed ? 'promoted' : 'already_admin', email };
  }

  const password = env.admin.bootstrapPassword;
  if (!password) {
    console.warn(
      `[admin] ADMIN_BOOTSTRAP_EMAIL (${email}) does not exist yet and ADMIN_BOOTSTRAP_PASSWORD is unset; register first or set a strong (>=12 char) ADMIN_BOOTSTRAP_PASSWORD.`
    );
    return { status: 'missing_password' };
  }

  if (!isStrongAdminPassword(password)) {
    console.warn(
      '[admin] ADMIN_BOOTSTRAP_PASSWORD must be 12–72 characters and include letters and numbers; refusing weak admin password.'
    );
    return { status: 'weak_password' };
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await User.create({
    name: env.admin.bootstrapName || 'PortiAI Administrator',
    email,
    passwordHash,
    role: 'ADMIN',
    accountStatus: 'active',
  });
  console.log(`[admin] Provisioned initial ADMIN account for ${email}.`);
  return { status: 'created', email };
};
