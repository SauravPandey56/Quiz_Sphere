import { sendErrorResponse } from '../../shared/errors/sendErrorResponse.js';
import { registerUserAccount, authenticateUser } from './auth.service.js';
import User from '../users/user.model.js';

export const registerUser = async (req, res) => {
  try {
    const authPayload = await registerUserAccount(req.body);
    res.status(201).json(authPayload);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const authPayload = await authenticateUser(email, password, { ip: req.ip });
    res.json(authPayload);
  } catch (error) {
    if (error?.retryAfterSeconds) res.set('Retry-After', String(error.retryAfterSeconds));
    sendErrorResponse(res, error);
  }
};

export const getMe = async (req, res) => {
  try {
    // protect() loads req.user as a lean object (no schema defaults). /me
    // returns the full document as before, with defaults applied.
    const user = await User.findById(req.user._id).select('-password');
    if (!user) return res.status(401).json({ message: 'Not authorized, user deactivated or not found' });
    res.status(200).json(user);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};
