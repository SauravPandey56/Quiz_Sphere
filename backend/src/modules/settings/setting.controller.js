import { sendErrorResponse } from '../../shared/errors/sendErrorResponse.js';
import {
  listActiveSettings,
  createOrReactivateSetting,
  removeSettingById
} from './setting.service.js';

export const getSettings = async (req, res) => {
  try {
    const settings = await listActiveSettings();
    res.json(settings);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const createSetting = async (req, res) => {
  try {
    const { setting, statusCode } = await createOrReactivateSetting(req.body);
    res.status(statusCode).json(setting);
  } catch (error) {
    sendErrorResponse(res, error);
  }
};

export const deleteSetting = async (req, res) => {
  try {
    await removeSettingById(req.params.id);
    res.json({ message: 'Setting removed successfully' });
  } catch (error) {
    sendErrorResponse(res, error);
  }
};
