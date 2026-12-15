import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  saveBase64ProfileImage,
  deleteLocalProfileImage,
  migrateBase64ProfileImages
} from '../src/shared/utils/profileImageStorage.js';

const samplePngBase64 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('ISS-18: saveBase64ProfileImage writes decoded bytes and deleteLocalProfileImage cleans up', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-uploads-'));
  try {
    const url = await saveBase64ProfileImage('user123', samplePngBase64, tempDir);
    assert.match(url, /^\/uploads\/profile-user123-.*\.png$/);

    const filename = path.basename(url);
    const savedPath = path.join(tempDir, filename);
    assert.equal(fs.existsSync(savedPath), true);
    assert.ok(fs.statSync(savedPath).size > 0);

    const deleted = await deleteLocalProfileImage(url, tempDir);
    assert.equal(deleted, true);
    assert.equal(fs.existsSync(savedPath), false);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('ISS-18: migrateBase64ProfileImages converts legacy base64 records safely without data loss', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-migrate-'));
  try {
    let savedCount = 0;
    const fakeUsers = [
      {
        _id: 'u1',
        profileImage: samplePngBase64,
        async save() { savedCount += 1; }
      },
      {
        _id: 'u2',
        profileImage: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=', // invalid format should be skipped safely
        async save() { throw new Error('Invalid image should not be saved'); }
      }
    ];

    const FakeUserModel = {
      find: async () => fakeUsers
    };

    const result = await migrateBase64ProfileImages(FakeUserModel, tempDir);
    assert.equal(result.totalFound, 2);
    assert.equal(result.migrated, 1);
    assert.equal(savedCount, 1);
    assert.match(fakeUsers[0].profileImage, /^\/uploads\/profile-u1-.*\.png$/);
    assert.equal(fakeUsers[1].profileImage, 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('ISS-18: migrateBase64ProfileImages supports dryRun and cleans up orphaned files on save failure', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qs-migrate-safe-'));
  try {
    const fakeUsers = [
      {
        _id: 'u-fail',
        profileImage: samplePngBase64,
        async save() { throw new Error('DB write failed'); }
      }
    ];
    const FakeUserModel = { find: async () => fakeUsers };

    const dryResult = await migrateBase64ProfileImages(FakeUserModel, { uploadsDir: tempDir, dryRun: true });
    assert.equal(dryResult.dryRun, true);
    assert.equal(dryResult.migrated, 1);
    assert.equal(fakeUsers[0].profileImage, samplePngBase64);

    const failResult = await migrateBase64ProfileImages(FakeUserModel, { uploadsDir: tempDir, dryRun: false });
    assert.equal(failResult.failed, 1);
    assert.equal(failResult.migrated, 0);
    assert.equal(fs.readdirSync(tempDir).length, 0);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
