import SystemSetting from './systemSetting.model.js';
import { ServiceError } from '../../shared/errors/ServiceError.js';

export const listActiveSettings = async () => {
  return SystemSetting.find({ isActive: true });
};

export const createOrReactivateSetting = async ({ type, value } = {}) => {
  if (typeof type !== 'string' || typeof value !== 'string' || !value.trim()) {
    throw new ServiceError(400, 'Setting type and value are required');
  }

  const settingExists = await SystemSetting.findOne({ type, value });

  if (settingExists) {
    if (!settingExists.isActive) {
      settingExists.isActive = true;
      await settingExists.save();
      return { setting: settingExists, statusCode: 200 };
    }
    throw new ServiceError(400, 'Setting already exists');
  }

  const setting = await SystemSetting.create({ type, value });
  return { setting, statusCode: 201 };
};

export const removeSettingById = async (settingId) => {
  const setting = await SystemSetting.findById(settingId);
  if (!setting) {
    throw new ServiceError(404, 'Setting not found');
  }

  await SystemSetting.findByIdAndDelete(settingId);
};
