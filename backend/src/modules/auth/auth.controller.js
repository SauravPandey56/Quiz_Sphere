import { registerUserAccount, authenticateUser } from './auth.service.js';

export const registerUser = async (req, res) => {
  try {
    const authPayload = await registerUserAccount(req.body);
    res.status(201).json(authPayload);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const authPayload = await authenticateUser(email, password);
    res.json(authPayload);
  } catch (error) {
    res.status(error.statusCode || 500).json({ message: error.message });
  }
};

export const getMe = async (req, res) => {
  try {
    res.status(200).json(req.user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
