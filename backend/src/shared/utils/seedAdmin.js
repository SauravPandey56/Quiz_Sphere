
import bcrypt from 'bcrypt';
import User from '../../modules/users/user.model.js';
import Course from '../../modules/courses/course.model.js';
import { AUDIT_ACTIONS, recordAudit } from '../../modules/audit/auditLog.model.js';
import { revokeAllAdminSessions } from '../../modules/admin/adminAuth.service.js';
import { validatePassword } from './validatePassword.js';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const ADMIN_SYNC_MESSAGES = {
  created: 'Master Admin account created successfully.',
  updated: 'Existing Admin credentials updated from environment; admin sessions revoked.',
  unchanged: 'Admin credentials unchanged.'
};

/**
 * Keeps the primary admin in step with ADMIN_EMAIL / ADMIN_PASSWORD without
 * touching it on ordinary restarts. The stored hash is only replaced (and
 * passwordChangedAt bumped, and admin sessions revoked) when the configured
 * password no longer matches it or the configured email differs.
 * Returns 'created' | 'updated' | 'unchanged'. Never logs credential values.
 */
export const syncPrimaryAdmin = async ({ email, password }) => {
  // Prefer the admin that already owns the configured email; otherwise the
  // oldest admin (the account an email change should move).
  const existingAdmin = await User.findOne({ email, role: 'admin' })
    || await User.findOne({ role: 'admin' }).sort({ createdAt: 1, _id: 1 });

  if (!existingAdmin) {
    await User.create({
      name: 'Master System Admin',
      email,
      password: await bcrypt.hash(password, 12),
      role: 'admin'
    });
    return 'created';
  }

  const emailChanged = existingAdmin.email !== email;
  const passwordChanged = !(await bcrypt.compare(password, existingAdmin.password || ''));
  if (!emailChanged && !passwordChanged) return 'unchanged';

  const changes = [];
  if (emailChanged) {
    changes.push({ field: 'email', from: existingAdmin.email, to: email });
    existingAdmin.email = email;
  }
  if (passwordChanged) {
    // Values are never recorded, only that the password changed.
    changes.push({ field: 'password', from: null, to: null });
    existingAdmin.password = await bcrypt.hash(password, 12);
    existingAdmin.passwordChangedAt = new Date();
  }
  await existingAdmin.save();
  await revokeAllAdminSessions(existingAdmin._id);
  await recordAudit({
    action: AUDIT_ACTIONS.ADMIN_CREDENTIALS_SYNCED,
    targetType: 'User',
    targetId: existingAdmin._id,
    changes,
    reason: 'ADMIN_EMAIL / ADMIN_PASSWORD changed in the backend environment'
  });
  return 'updated';
};

export const seedInitialData = async () => {
  try {
    const defaultCourses = [
      'B.tech', 'M.tech', 'BCA', 'MCA', 'B.sc', 'M.sc',
      'Bachelor of Science', 'Master of Science', 'Bachelor of Arts',
      'Master of Arts', 'Bachelor of Technology',
      'Master of Business Administration'
    ];

    for (const courseName of defaultCourses) {
      const exists = await Course.findOne({ name: courseName });

      if (!exists) {
        await Course.create({
          name: courseName,
          description: 'Pre-populated course.'
        });
      }
    }

    const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (!adminEmail || !adminPassword) {
      console.warn('Admin credentials missing. Skipping admin bootstrap.');
      return;
    }

    // Prevent changing another user's account into an admin.
    const emailOwner = await User.findOne({ email: adminEmail });

    if (emailOwner && emailOwner.role !== 'admin') {
      throw new Error('Configured ADMIN_EMAIL already belongs to a non-admin user.');
    }

    if (!EMAIL_REGEX.test(adminEmail)) {
      throw new Error('ADMIN_EMAIL is not a valid email address.');
    }
    if (!validatePassword(adminPassword)) {
      // Production refuses to start (see validateSecurityConfig); development
      // keeps working with a warning.
      if (process.env.NODE_ENV === 'production') {
        throw new Error('ADMIN_PASSWORD does not meet the password policy.');
      }
      console.warn('ADMIN_PASSWORD does not meet the password policy (allowed outside production only).');
    }

    const outcome = await syncPrimaryAdmin({ email: adminEmail, password: adminPassword });
    console.log(ADMIN_SYNC_MESSAGES[outcome]);
  } catch (error) {
    console.error('Error seeding initial data:', error);
    throw error;
  }
};
