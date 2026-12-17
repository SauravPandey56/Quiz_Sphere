import React, { useContext, useState } from 'react';
import { Lock, Mail, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { AuthContext } from '../../auth/context/AuthContext';
import QuizSphereLogo from '../../../components/logo/QuizSphereLogo';

// Admin portal sign-in. Candidates and examiners keep using the normal login
// page; this form only accepts the environment-managed administrator.
const AdminLoginPage = ({ onSignedIn }) => {
  const { adminLogin } = useContext(AuthContext);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg)] text-[var(--text)] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-xl p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-8">
          <QuizSphereLogo size="sm" />
          <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-brand-500/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-brand-600">
            <ShieldCheck size={14} aria-hidden="true" /> Administrator
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight font-heading">Admin sign-in</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">Restricted to the QuizSphere administrator.</p>
        </div>

        {error && (
          <div role="alert" className="bg-red-500/10 border border-red-500/20 text-red-500 px-4 py-3 rounded-xl mb-6 text-sm font-semibold">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Email</span>
            <div className="mt-1 flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 focus-within:ring-2 focus-within:ring-brand-500/40">
              <Mail size={18} className="text-[var(--muted)] shrink-0" aria-hidden="true" />
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent px-3 py-3 text-sm outline-none"
                name="email"
              />
            </div>
          </label>

          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">Password</span>
            <div className="mt-1 flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 focus-within:ring-2 focus-within:ring-brand-500/40">
              <Lock size={18} className="text-[var(--muted)] shrink-0" aria-hidden="true" />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent px-3 py-3 text-sm outline-none"
                name="password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-[var(--muted)] hover:text-[var(--text)] p-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting || !email || !password}
            className="w-full rounded-xl bg-brand-600 py-3 text-sm font-bold text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminLoginPage;
