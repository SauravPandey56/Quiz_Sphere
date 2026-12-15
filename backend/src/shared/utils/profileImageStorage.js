import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = path.resolve(__dirname, '../../../uploads');
export const ALLOWED_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
export const ALLOWED_IMAGE_URL_REGEX = /^(https?:\/\/|\/uploads\/)/i;
export const MAX_PROFILE_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB

export const validateProfileImage = (profileImage) => {
  if (profileImage === '' || profileImage === null) return null;
  if (typeof profileImage !== 'string') {
    return 'Invalid profile image format.';
  }

  const trimmed = profileImage.trim();
  if (trimmed === '') return null;

  const dataUrlMatch = trimmed.match(ALLOWED_IMAGE_DATA_URL_REGEX);
  if (dataUrlMatch) {
    const base64Data = dataUrlMatch[2];
    const padding = base64Data.endsWith('==') ? 2 : base64Data.endsWith('=') ? 1 : 0;
    const byteSize = Math.floor((base64Data.length * 3) / 4) - padding;
    if (byteSize > MAX_PROFILE_IMAGE_BYTES) {
      return 'Profile image size must be less than 2MB.';
    }
    return null;
  }

  if (ALLOWED_IMAGE_URL_REGEX.test(trimmed)) {
    return null;
  }

  return 'Unsupported image format. Please upload a JPG, JPEG, PNG, or WEBP image.';
};

export const saveBase64ProfileImage = async (userId, dataUrl, uploadsDir = UPLOADS_DIR) => {
  const match = dataUrl.trim().match(ALLOWED_IMAGE_DATA_URL_REGEX);
  if (!match) return null;

  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');

  await fs.promises.mkdir(uploadsDir, { recursive: true });
  const filename = `profile-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const filePath = path.join(uploadsDir, filename);
  await fs.promises.writeFile(filePath, buffer);

  return `/uploads/${filename}`;
};

export const deleteLocalProfileImage = async (profileImageUrl, uploadsDir = UPLOADS_DIR) => {
  if (typeof profileImageUrl !== 'string' || !profileImageUrl.startsWith('/uploads/')) {
    return false;
  }
  const filename = path.basename(profileImageUrl);
  if (!filename || filename === '.' || filename === '..') return false;

  const filePath = path.join(uploadsDir, filename);
  try {
    await fs.promises.unlink(filePath);
    return true;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('Failed to remove old profile image:', err.message);
    }
    return false;
  }
};

export const createLocalProfileImageStorage = (uploadsDir = UPLOADS_DIR) => ({
  save: (userId, dataUrl) => saveBase64ProfileImage(userId, dataUrl, uploadsDir),
  remove: (profileImageUrl) => deleteLocalProfileImage(profileImageUrl, uploadsDir)
});

export const defaultProfileImageStorage = createLocalProfileImageStorage();

export const migrateBase64ProfileImages = async (
  UserModel,
  options = UPLOADS_DIR
) => {
  const opts = typeof options === 'string'
    ? { uploadsDir: options, dryRun: false }
    : { uploadsDir: options?.uploadsDir || UPLOADS_DIR, dryRun: Boolean(options?.dryRun) };

  const users = await UserModel.find({
    profileImage: { $regex: /^data:image\/(jpeg|jpg|png|webp);base64,/ }
  });

  let migrated = 0;
  let failed = 0;
  let skipped = 0;

  for (const user of users) {
    const error = validateProfileImage(user.profileImage);
    if (error) {
      skipped += 1;
      continue;
    }

    if (opts.dryRun) {
      migrated += 1;
      continue;
    }

    let savedUrl = null;
    try {
      savedUrl = await saveBase64ProfileImage(user._id, user.profileImage, opts.uploadsDir);
      if (savedUrl) {
        user.profileImage = savedUrl;
        await user.save();
        migrated += 1;
      }
    } catch {
      failed += 1;
      if (savedUrl) {
        await deleteLocalProfileImage(savedUrl, opts.uploadsDir);
      }
    }
  }
  return { totalFound: users.length, migrated, failed, skipped, dryRun: opts.dryRun };
};
