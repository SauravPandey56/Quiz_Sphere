import {
  updateUserProfile,
  listNonAdminUsers,
  deleteUserById,
  toggleUserActiveStatus,
  listGlobalPerformance,
  createManagedUser
} from './user.service.js';

export const updateProfile = async (req, res) => {
  try {
    const updatedUser = await updateUserProfile(req.user._id, req.body);
    res.json(updatedUser);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getUsers = async (req, res) => {
  try {
    const users = await listNonAdminUsers();
    res.json(users);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const deleteUser = async (req, res) => {
  try {
    await deleteUserById(req.params.id);
    res.json({ message: 'User completely deleted' });
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const toggleBlockUser = async (req, res) => {
  try {
    const result = await toggleUserActiveStatus(req.params.id);
    res.json(result);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getGlobalPerformance = async (req, res) => {
  try {
    const attempts = await listGlobalPerformance();
    res.json(attempts);
  } catch (error) {
    console.error('Global performance error:', error);
    res.status(500).json({ message: 'Unable to load global performance data' });
  }
};

export const createUserByAdmin = async (req, res) => {
  try {
    const userObject = await createManagedUser(req.body);
    res.status(201).json(userObject);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};
