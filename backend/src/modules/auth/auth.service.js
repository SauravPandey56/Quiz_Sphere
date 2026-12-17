import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import User from '../users/user.model.js';
import { JWT_ALGORITHMS, getLoginLimits } from '../../config/security.js';
import { findActiveBlock, registerFailure, clearFailures } from '../admin/loginThrottle.service.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { validatePassword, PASSWORD_MESSAGE } from '../../shared/utils/validatePassword.js';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

// Roles a visitor may pick on the public sign-up form.
const SELF_REGISTER_ROLES = ['candidate', 'examiner'];

export const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    algorithm: JWT_ALGORITHMS[0],
    expiresIn: '30d',
  });
};

const formatAuthResponse = (user) => ({
  _id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  course: user.course,
  profileImage: user.profileImage,
  contactNumber: user.contactNumber,
  dob: user.dob,
  address: user.address,
  fatherName: user.fatherName,
  token: generateToken(user._id),
});

export const registerUserAccount = async ({
  name,
  email,
  password,
  role,
  course,
  universityCampus,
  branch,
  semester,
  section,
}) => {
  if (role === 'admin') {
    throw new ServiceError(403, 'Public administrator registration is forbidden.');
  }

  if (role !== undefined && role !== null && role !== '' && !SELF_REGISTER_ROLES.includes(role)) {
    throw new ServiceError(400, 'Invalid role');
  }

  // Only plain strings reach the database query (blocks {"$ne": ...} style operators).
  if (typeof email !== 'string' || !EMAIL_REGEX.test(email)) {
    throw new ServiceError(400, 'Invalid email format');
  }

  if (!validatePassword(password)) {
    throw new ServiceError(400, PASSWORD_MESSAGE);
  }

  const userExists = await User.findOne({ email });
  if (userExists) {
    throw new ServiceError(400, 'User already exists');
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(password, salt);

  const user = await User.create({
    name,
    email,
    password: hashedPassword,
    role: role || 'candidate',
    course: course || undefined,
    universityCampus,
    branch,
    semester,
    section,
  });

  if (!user) {
    throw new ServiceError(400, 'Invalid user data');
  }

  return formatAuthResponse(user);
};

// Failed-login keys (Phase F, B-0). The email is lower-cased for the counter
// only; the account lookup below is unchanged.
const loginThrottleKeys = (email, ip) => {
  const account = email.trim().toLowerCase();
  const source = ip || 'unknown';
  return {
    accountIp: `login-acct-ip:${account}|${source}`,
    account: `login-acct:${account}`,
    ip: `login-ip:${source}`
  };
};

export const authenticateUser = async (email, password, { ip } = {}) => {
  // Reject operator objects such as {"$ne": null}: they would otherwise match
  // an arbitrary account in User.findOne.
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
    throw new ServiceError(400, 'Email and password are required');
  }

  const limits = getLoginLimits();
  const windowMs = limits.windowMinutes * 60 * 1000;
  const keys = loginThrottleKeys(email, ip);
  const blockedUntil = await findActiveBlock([
    { key: keys.accountIp, max: limits.maxPerAccountIp },
    { key: keys.account, max: limits.maxPerAccount },
    { key: keys.ip, max: limits.maxPerIp }
  ]);
  if (blockedUntil) {
    const error = new ServiceError(429, 'Too many requests, please try again later.');
    error.retryAfterSeconds = Math.max(1, Math.ceil((blockedUntil.getTime() - Date.now()) / 1000));
    throw error;
  }

  const user = await User.findOne({ email });

  // Administrators sign in only through the admin portal
  // (POST /api/admin/auth/login). Same response as a wrong password, so this
  // endpoint does not reveal which accounts are administrators.
  if (!user || !(await bcrypt.compare(password, user.password)) || user.role === 'admin') {
    // Only a failed credential check is counted, so concurrent successful
    // logins from one shared IP never use up anyone's budget.
    await Promise.all([
      registerFailure(keys.accountIp, windowMs),
      registerFailure(keys.account, windowMs),
      registerFailure(keys.ip, windowMs)
    ]);
    throw new ServiceError(401, 'Invalid email or password');
  }

  // The owner proved the password: forget this account's failures.
  await Promise.all([clearFailures(keys.accountIp), clearFailures(keys.account)]);

  if (!user.isActive) {
    throw new ServiceError(403, 'Your account has been deactivated.');
  }

  return formatAuthResponse(user);
};
