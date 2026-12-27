import React, { useContext, useState } from 'react';
import { AuthContext } from '../../auth/context/AuthContext';
import QuizSphereLogo from '../../../components/logo/QuizSphereLogo';
import { ThemeToggle } from '../../../components/layout/AppShell';
import { Alert, Button, Field, PasswordInput, TextInput } from '../../../components/ui';

// Admin portal sign-in. Candidates and examiners keep using the normal login
// page; this form only accepts the environment-managed administrator.
const AdminLoginPage = ({ onSignedIn }) => {
  const { adminLogin } = useContext(AuthContext);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await adminLogin(email, password);
      setPassword('');
      onSignedIn?.();
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) setError('Too many sign-in attempts. Please wait and try again later.');
      else if (status === 400 || status === 401) setError(err.response?.data?.message || 'Invalid email or password');
      else setError('Sign-in is unavailable right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[1360px] items-center justify-between px-4 py-4 sm:px-6 lg:px-10"><QuizSphereLogo /><ThemeToggle className="-mr-2" /></header>
      <main className="mx-auto w-full max-w-[448px] px-4 pb-16 pt-10 sm:pt-20">
        <h1 className="font-serif text-headline">Administrator sign-in</h1>
        <p className="mt-2 text-muted">Restricted to the QuizSphere administrator</p>
        <div className="mt-8 rounded-card bg-surface p-5 shadow-card sm:p-8">
        {error && <Alert tone="danger" className="mb-5">{error}</Alert>}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Field label="Email" required>
            <TextInput type="email" name="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password" required>
            <PasswordInput name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={submitting} disabled={!email || !password} className="mt-2 w-full">
            {submitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
        </div>
      </main>
    </div>
  );
};

export default AdminLoginPage;
