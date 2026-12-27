import React, { useContext, useRef, useState } from 'react';
import { AuthContext } from '../../auth/context/AuthContext';
import { ThemeContext } from '../../../context/ThemeContext';
import { updateProfileRequest } from '../../../services/profileService';
import { Alert, Avatar, Button, Field, Panel, PasswordInput, Section, Segmented, TextArea, TextInput } from '../../../components/ui';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB

const toForm = (data) => ({
  name: data?.name || '',
  password: '',
  profileImage: data?.profileImage || '',
  contactNumber: data?.contactNumber || '',
  dob: data?.dob ? new Date(data.dob).toISOString().split('T')[0] : '',
  address: data?.address || '',
  fatherName: data?.fatherName || '',
});

const ProfileEditor = () => {
  const { user, updateUser } = useContext(AuthContext);
  const { theme, toggleTheme } = useContext(ThemeContext);
  const fileInputRef = useRef(null);
  const [formData, setFormData] = useState(() => toForm(user));
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const bind = (name) => ({ name, value: formData[name], onChange: (e) => setFormData((prev) => ({ ...prev, [name]: e.target.value })) });
  const showError = (text) => setMessage({ tone: 'danger', text });

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (!ALLOWED_MIME_TYPES.includes(file.type.toLowerCase())) {
      showError('That file type is not supported. Choose a JPG, PNG or WEBP photo.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      showError('That photo is larger than 2 MB. Choose a smaller one.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') return;
      setMessage({ tone: 'accent', text: 'Photo ready. Save your profile to keep it.' });
      setFormData((prev) => ({ ...prev, profileImage: reader.result }));
    };
    reader.onerror = () => showError('That photo could not be read. Try another file.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const payload = { ...formData };
      if (!payload.password) delete payload.password;
      const data = await updateProfileRequest(payload);
      updateUser(data);
      setFormData(toForm(data));
      setMessage({ tone: 'success', text: 'Your profile is saved.' });
    } catch (err) {
      showError(err.response?.data?.message || 'Your profile was not saved. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_280px]">
      <form onSubmit={handleSubmit} className="min-w-0">
        <Panel>
          <div className="flex flex-wrap items-center gap-5 border-b border-line p-5 sm:p-8">
            <Avatar name={formData.name} src={formData.profileImage} size={88} />
            <div className="min-w-0 flex-1 basis-52">
              <p className="font-serif text-title break-words">{user?.name}</p>
              <p className="text-sm text-muted break-words">{user?.email}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button size="sm" onClick={() => fileInputRef.current.click()}>Change photo</Button>
                <span className="text-caption text-muted">JPG, PNG or WEBP, up to 2 MB</span>
              </div>
              <input ref={fileInputRef} type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="hidden" aria-label="Profile photo" tabIndex={-1} onChange={handleImageUpload} />
            </div>
          </div>

          <div className="p-5 sm:p-8">
            <h2 className="mb-4 text-section">Personal details</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Full name" required><TextInput {...bind('name')} type="text" autoComplete="name" /></Field>
              <Field label="Contact number"><TextInput {...bind('contactNumber')} type="tel" autoComplete="tel" /></Field>
              <Field label="Father’s name"><TextInput {...bind('fatherName')} type="text" autoComplete="off" /></Field>
              <Field label="Date of birth"><TextInput {...bind('dob')} type="date" autoComplete="bday" /></Field>
              <Field label="Address" className="sm:col-span-2"><TextArea {...bind('address')} rows={2} className="min-h-20!" autoComplete="street-address" /></Field>
            </div>
          </div>

          <div className="border-t border-line p-5 sm:p-8">
            <h2 className="mb-4 text-section">Password</h2>
            <Field label="New password" hint="Leave empty to keep your current one. A new password needs 8 or more characters with upper and lower case letters, a number and a symbol. You will sign in again afterwards." className="max-w-md">
              <PasswordInput {...bind('password')} autoComplete="new-password" />
            </Field>
          </div>

          <div className="flex flex-col gap-4 border-t border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-6">
            <div className="min-w-0 flex-1">{message && <Alert tone={message.tone}>{message.text}</Alert>}</div>
            <Button type="submit" variant="primary" loading={saving}>{saving ? 'Saving…' : 'Save profile'}</Button>
          </div>
        </Panel>
      </form>

      <Section title="Appearance" description="Saved on this device">
        <Segmented
          label="Theme"
          className="pt-2"
          value={theme === 'dark' ? 'dark' : 'light'}
          onChange={(value) => { if (value !== theme) toggleTheme(); }}
          options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
        />
      </Section>
    </div>
  );
};

export default ProfileEditor;
