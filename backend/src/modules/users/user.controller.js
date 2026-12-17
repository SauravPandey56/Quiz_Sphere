import { sendErrorResponse } from '../../shared/errors/sendErrorResponse.js';
import {
  updateUserProfile,
  listNonAdminUsers,
  deleteUserById,
  toggleUserActiveStatus,
  listGlobalPerformance,
  createManagedUser,
  correctCandidateAcademicDetails,
  listAcademicDetailHistory
} from './user.service.js';

export const updateProfile = async (req, res) => {
  try {
    const updatedUser = await updateUserProfile(req.user._id, req.body);
    res.json(updatedUser);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const getUsers = async (req, res) => {
  try {
    const users = await listNonAdminUsers();
    res.json(users);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const deleteUser = async (req, res) => {
  try {
    await deleteUserById(req.params.id, req.user);
    res.json({ message: 'User completely deleted' });
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const toggleBlockUser = async (req, res) => {
  try {
    const result = await toggleUserActiveStatus(req.params.id, req.user);
    res.json(result);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const getGlobalPerformance = async (req, res) => {
  try {
    const attempts = await listGlobalPerformance();
    res.json(attempts);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to load global performance data');
  }
};

export const createUserByAdmin = async (req, res) => {
  try {
    const userObject = await createManagedUser(req.body, req.user);
    res.status(201).json(userObject);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const correctAcademicDetails = async (req, res) => {
  try {
    const result = await correctCandidateAcademicDetails(req.user, req.params.id, req.body);
    res.json(result);
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to update academic details');
  }
};

export const getAcademicDetailHistory = async (req, res) => {
  try {
    res.json(await listAcademicDetailHistory(req.params.id));
  } catch (error) {
    sendErrorResponse(res, error, 'Unable to load academic detail history');
  }
};
