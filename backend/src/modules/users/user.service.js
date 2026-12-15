import bcrypt from 'bcryptjs';
import User from './user.model.js';
import ExamSession from '../exam-sessions/examSession.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { validatePassword, PASSWORD_MESSAGE } from '../../shared/utils/validatePassword.js';
import {
  validateProfileImage,
  saveBase64ProfileImage,
  deleteLocalProfileImage,
  ALLOWED_IMAGE_DATA_URL_REGEX
} from '../../shared/utils/profileImageStorage.js';

export const updateUserProfile = async (userId, payload) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ServiceError(404, 'User not found');
  }

  if (payload.profileImage !== undefined) {
    const imageError = validateProfileImage(payload.profileImage);
    if (imageError) {
      throw new ServiceError(400, imageError);
    }

    const trimmed = typeof payload.profileImage === 'string' ? payload.profileImage.trim() : '';
    const previousImage = user.profileImage;

    if (ALLOWED_IMAGE_DATA_URL_REGEX.test(trimmed)) {
      user.profileImage = await saveBase64ProfileImage(user._id, trimmed);
      if (previousImage && previousImage !== user.profileImage) {
        await deleteLocalProfileImage(previousImage);
      }
    } else {
      user.profileImage = trimmed;
      if (previousImage && previousImage !== trimmed) {
        await deleteLocalProfileImage(previousImage);
      }
    }
  }

  user.name = payload.name || user.name;
  if (payload.contactNumber !== undefined) user.contactNumber = payload.contactNumber;
  if (payload.dob !== undefined) user.dob = payload.dob;
  if (payload.address !== undefined) user.address = payload.address;
  if (payload.fatherName !== undefined) user.fatherName = payload.fatherName;
  if (payload.universityCampus !== undefined) user.universityCampus = payload.universityCampus;
  if (payload.branch !== undefined) user.branch = payload.branch;
  if (payload.semester !== undefined) user.semester = payload.semester;
  if (payload.section !== undefined) user.section = payload.section;

  if (payload.password) {
    if (!validatePassword(payload.password)) {
      throw new ServiceError(400, PASSWORD_MESSAGE);
    }
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(payload.password, salt);
    user.passwordChangedAt = new Date();
  }

  const updatedUser = await user.save();

  return {
    _id: updatedUser._id,
    name: updatedUser.name,
    email: updatedUser.email,
    role: updatedUser.role,
    course: updatedUser.course,
    profileImage: updatedUser.profileImage,
    contactNumber: updatedUser.contactNumber,
    dob: updatedUser.dob,
    address: updatedUser.address,
    fatherName: updatedUser.fatherName,
    universityCampus: updatedUser.universityCampus,
    branch: updatedUser.branch,
    semester: updatedUser.semester,
    section: updatedUser.section
  };
};

export const listNonAdminUsers = async () => {
  return User.find({ role: { $ne: 'admin' } })
    .select('-password')
    .populate('course', 'name');
};

export const deleteUserById = async (userId) => {
  await User.findByIdAndDelete(userId);
};

export const toggleUserActiveStatus = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ServiceError(404, 'User not found');
  }
  user.isActive = !user.isActive;
  await user.save();
  return {
    message: `User ${user.isActive ? 'unblocked' : 'blocked'} successfully`,
    isActive: user.isActive
  };
};

export const listGlobalPerformance = async () => {
  const sessions = await ExamSession.find({ status: { $in: ['submitted', 'auto_submitted'] } })
    .populate({
      path: 'candidate',
      select: 'name email universityCampus branch semester section course',
      populate: { path: 'course', select: 'name' }
    })
    .populate({
      path: 'examDeployment',
      populate: { path: 'quiz', select: 'title totalMarks course', populate: { path: 'course', select: 'name' } }
    })
    .sort({ endTime: -1 });

  return sessions
    .filter((session) => session.candidate && session.examDeployment?.quiz)
    .map((session) => ({
      ...session.toObject(),
      status: 'completed',
      deploymentId: session.examDeployment._id,
      quizId: session.examDeployment.quiz._id,
      quiz: session.examDeployment.quiz
    }));
};

export const createManagedUser = async ({
  name,
  email,
  password,
  role,
  course,
  universityCampus,
  branch,
  semester,
  section
}) => {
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
    role,
    course,
    universityCampus,
    branch,
    semester,
    section
  });

  const userObject = user.toObject();
  delete userObject.password;
  return userObject;
};
