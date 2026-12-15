import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import User from '../users/user.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { validatePassword, PASSWORD_MESSAGE } from '../../shared/utils/validatePassword.js';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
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

  if (!EMAIL_REGEX.test(email)) {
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

export const authenticateUser = async (email, password) => {
  const user = await User.findOne({ email });

  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new ServiceError(401, 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new ServiceError(403, 'Your account has been deactivated.');
  }

  return formatAuthResponse(user);
};
