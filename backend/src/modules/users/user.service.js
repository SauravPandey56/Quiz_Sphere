import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import User from './user.model.js';
import ExamSession from '../exam-sessions/examSession.model.js';
import AuditLog, { AUDIT_ACTIONS, recordAudit } from '../audit/auditLog.model.js';
import { findApprovedDeploymentIds } from '../exam-sessions/approvedScope.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';
import { validatePassword, PASSWORD_MESSAGE } from '../../shared/utils/validatePassword.js';
import {
  validateProfileImage,
  saveBase64ProfileImage,
  deleteLocalProfileImage,
  ALLOWED_IMAGE_DATA_URL_REGEX
} from '../../shared/utils/profileImageStorage.js';


// Academic targeting fields (E-07). Exam deployments target candidates by these.
export const ACADEMIC_FIELDS = ['universityCampus', 'branch', 'semester', 'section'];
const MAX_ACADEMIC_TEXT_LENGTH = 100;

// Comparable form: trimmed strings, numeric semester; '', null and undefined
// all mean "not set".
const normalizeAcademicValue = (field, value) => {
  if (value === undefined || value === null) return null;
  if (field === 'semester') {
    if (value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : String(value);
  }
  const text = String(value).trim();
  return text === '' ? null : text;
};

const sameAcademicValue = (field, a, b) => (
  normalizeAcademicValue(field, a) === normalizeAcademicValue(field, b)
);

export const updateUserProfile = async (userId, payload) => {
  const user = await User.findById(userId);
  if (!user) {
    throw new ServiceError(404, 'User not found');
  }

  if (user.role === 'candidate') {
    // E-07: these fields decide which exams a candidate may take, so after
    // registration only an administrator can change them (see
    // correctCandidateAcademicDetails). Re-sending the current values is fine.
    const attempted = ACADEMIC_FIELDS.filter((field) => (
      payload[field] !== undefined
      && !sameAcademicValue(field, payload[field], user[field])
    ));
    if (attempted.length > 0) {
      throw new ServiceError(
        403,
        'Campus, branch, semester and section can only be changed by an administrator'
      );
    }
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
  if (user.role !== 'candidate') {
    if (payload.universityCampus !== undefined) user.universityCampus = payload.universityCampus;
    if (payload.branch !== undefined) user.branch = payload.branch;
    if (payload.semester !== undefined) user.semester = payload.semester;
    if (payload.section !== undefined) user.section = payload.section;
  }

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

const MANAGED_ROLES = ['candidate', 'examiner'];
const MANAGED_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export const listNonAdminUsers = async () => {
  return User.find({ role: { $ne: 'admin' } })
    .select('-password')
    .populate('course', 'name');
};

// A-01: administrator accounts (including the acting admin's own) cannot be
// deleted or blocked through user management. The primary admin is managed
// only through ADMIN_EMAIL / ADMIN_PASSWORD in the backend environment.
const assertManageableTarget = (target, actor) => {
  if (actor && String(target._id) === String(actor._id)) {
    throw new ServiceError(409, 'You cannot delete or block your own account');
  }
  if (target.role === 'admin') {
    throw new ServiceError(403, 'Administrator accounts cannot be deleted or blocked here');
  }
};

const assertObjectId = (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ServiceError(400, 'Invalid user id');
  }
};

export const deleteUserById = async (userId, actor) => {
  assertObjectId(userId);
  const target = await User.findById(userId).select('role email');
  // Unknown ids stay a no-op success, as before.
  if (!target) return;
  assertManageableTarget(target, actor);
  await User.deleteOne({ _id: target._id, role: { $ne: 'admin' } });
  await recordAudit({
    action: AUDIT_ACTIONS.USER_DELETED,
    actor: actor?._id ?? null,
    actorRole: actor?.role ?? 'system',
    targetType: 'User',
    targetId: target._id,
    changes: [{ field: 'role', from: target.role, to: null }]
  });
};

export const toggleUserActiveStatus = async (userId, actor) => {
  assertObjectId(userId);
  const user = await User.findById(userId);
  if (!user) {
    throw new ServiceError(404, 'User not found');
  }
  assertManageableTarget(user, actor);
  user.isActive = !user.isActive;
  await user.save();
  await recordAudit({
    action: AUDIT_ACTIONS.USER_BLOCK_TOGGLED,
    actor: actor?._id ?? null,
    actorRole: actor?.role ?? 'system',
    targetType: 'User',
    targetId: user._id,
    changes: [{ field: 'isActive', from: !user.isActive, to: user.isActive }]
  });
  return {
    message: `User ${user.isActive ? 'unblocked' : 'blocked'} successfully`,
    isActive: user.isActive
  };
};

export const listGlobalPerformance = async () => {
  const approvedDeploymentIds = await findApprovedDeploymentIds();
  const sessions = await ExamSession.find({
    status: { $in: ['submitted', 'auto_submitted'] },
    examDeployment: { $in: approvedDeploymentIds }
  })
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
} = {}, actor) => {
  // A-02: user management creates candidates and examiners only. The single
  // primary admin comes from the backend environment (seedAdmin.js).
  const requestedRole = role === undefined || role === null || role === '' ? 'candidate' : role;
  if (!MANAGED_ROLES.includes(requestedRole)) {
    throw new ServiceError(requestedRole === 'admin' ? 403 : 400,
      requestedRole === 'admin'
        ? 'Administrator accounts cannot be created through user management'
        : 'Invalid role');
  }
  if (typeof email !== 'string' || !MANAGED_EMAIL_REGEX.test(email)) {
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
    role: requestedRole,
    course,
    universityCampus,
    branch,
    semester,
    section
  });

  await recordAudit({
    action: AUDIT_ACTIONS.USER_CREATED,
    actor: actor?._id ?? null,
    actorRole: actor?.role ?? 'system',
    targetType: 'User',
    targetId: user._id,
    changes: [{ field: 'role', from: null, to: requestedRole }]
  });

  const userObject = user.toObject();
  delete userObject.password;
  return userObject;
};

// Validates one admin-supplied academic value; returns the value to store
// (undefined clears the field).
const parseAcademicCorrection = (field, value) => {
  if (value === null || value === '') return undefined;
  if (field === 'semester') {
    const n = Number(value);
    if (typeof value === 'boolean' || !Number.isInteger(n) || n < 1 || n > 8) {
      throw new ServiceError(400, 'Semester must be a whole number from 1 to 8');
    }
    return n;
  }
  if (typeof value !== 'string') {
    throw new ServiceError(400, `${field} must be text`);
  }
  const text = value.trim();
  if (text.length > MAX_ACADEMIC_TEXT_LENGTH) {
    throw new ServiceError(400, `${field} must be at most ${MAX_ACADEMIC_TEXT_LENGTH} characters`);
  }
  return text === '' ? undefined : text;
};

// E-07: the only way to change a candidate's campus/branch/semester/section
// after registration. Admin-only (enforced by the route), audited, and refused
// while the candidate has an exam in progress so eligibility cannot change
// mid-exam.
export const correctCandidateAcademicDetails = async (admin, targetUserId, payload = {}) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new ServiceError(404, 'User not found');
  }
  const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
  if (reason.length < 3 || reason.length > 500) {
    throw new ServiceError(400, 'A reason of 3 to 500 characters is required');
  }

  const provided = ACADEMIC_FIELDS.filter((field) => payload[field] !== undefined);
  if (provided.length === 0) {
    throw new ServiceError(400, 'Provide at least one of: universityCampus, branch, semester, section');
  }
  const parsed = Object.fromEntries(provided.map((field) => [field, parseAcademicCorrection(field, payload[field])]));

  const user = await User.findById(targetUserId);
  if (!user) {
    throw new ServiceError(404, 'User not found');
  }
  if (user.role !== 'candidate') {
    throw new ServiceError(400, 'Academic details can only be corrected for candidates');
  }

  const changes = provided
    .filter((field) => !sameAcademicValue(field, parsed[field], user[field]))
    .map((field) => ({
      field,
      from: normalizeAcademicValue(field, user[field]),
      to: normalizeAcademicValue(field, parsed[field])
    }));
  if (changes.length === 0) {
    throw new ServiceError(400, 'No changes: the values are already set');
  }

  const activeAttempt = await ExamSession.exists({ candidate: user._id, status: 'in_progress' });
  if (activeAttempt) {
    throw new ServiceError(409, 'The candidate has an exam in progress; try again after it is submitted');
  }

  const previous = Object.fromEntries(ACADEMIC_FIELDS.map((field) => [field, user[field]]));
  for (const { field } of changes) {
    user[field] = parsed[field];
  }
  await user.save();

  try {
    await AuditLog.create({
      action: AUDIT_ACTIONS.ACADEMIC_DETAILS_CORRECTED,
      actor: admin._id,
      actorRole: admin.role,
      targetType: 'User',
      targetId: user._id,
      changes,
      reason
    });
  } catch (auditError) {
    // Never keep an unaudited change: put the old values back.
    for (const { field } of changes) {
      user[field] = previous[field];
    }
    await user.save();
    throw auditError;
  }

  return {
    _id: user._id,
    name: user.name,
    universityCampus: user.universityCampus,
    branch: user.branch,
    semester: user.semester,
    section: user.section,
    changes
  };
};

export const listAcademicDetailHistory = async (targetUserId) => {
  if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new ServiceError(404, 'User not found');
  }
  if (!(await User.exists({ _id: targetUserId }))) {
    throw new ServiceError(404, 'User not found');
  }
  const entries = await AuditLog.find({
    targetType: 'User',
    targetId: targetUserId,
    action: AUDIT_ACTIONS.ACADEMIC_DETAILS_CORRECTED
  })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('actor', 'name email')
    .lean();
  return entries.map(({ _id, actor, actorRole, changes, reason, createdAt }) => ({
    _id, actor, actorRole, changes, reason, createdAt
  }));
};
