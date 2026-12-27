import React, { useContext, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import QuizSphereLogo from '../../../components/logo/QuizSphereLogo';
import ContactForm from '../../../components/common/ContactForm';
import ContactLinks from '../../../components/common/ContactLinks';
import { ThemeToggle } from '../../../components/layout/AppShell';
import AnswerOptions from '../../exam/components/AnswerOptions';
import QuestionPalette from '../../exam/components/QuestionPalette';
import { Alert, Bubble, Button, CircledScore, Facts, Field, PasswordInput, TextInput } from '../../../components/ui';

const FEATURES = [
  {
    title: 'Build',
    text: 'Write questions one by one or import them in bulk, preview them as a candidate, then send the quiz for approval.',
    sample: <div className="flex items-center gap-2">{['A', 'B', 'C', 'D'].map((l) => <Bubble key={l} letter={l} size="lg" filled={l === 'B'} />)}<span className="ml-3 text-sm text-muted">2 marks,<br />−0.5 if wrong</span></div>,
  },
  {
    title: 'Schedule',
    text: 'Open an exam for the right course, campus, branch, semester and section, for exactly the time window you set.',
    sample: <Facts className="border-y border-line" rows={[['Opens', 'Monday, 10:00'], ['Closes', 'Monday, 11:30'], ['For', 'CSE, semester 5']]} />,
  },
  {
    title: 'Sit',
    text: 'Candidates get one question at a time, a clear timer, and an answer sheet that shows what is filled in and what to come back to.',
    sample: <p className="flex items-center gap-4 font-medium"><span className="text-3xl">27:24</span><span className="text-sm font-normal text-muted">5 of 12 answered,<br />2 to come back to</span></p>,
  },
  {
    title: 'Understand',
    text: 'Scores are ready on submission. Trends and rankings show candidates and examiners what to work on next.',
    sample: <CircledScore className="-ml-3 text-[2.75rem]!">21<span className="text-[0.5em]"> / 24</span></CircledScore>,
  },
];

const SAFEGUARDS = [
  { title: 'Full-screen exams', text: 'Leaving the exam window is a violation. The third one submits the attempt.' },
  { title: 'Answers save themselves', text: 'Every answer is saved as you go, so a dropped connection does not cost you your work.' },
  { title: 'The server keeps time', text: 'Deadlines and grading happen on the server, never on the candidate’s device.' },
  { title: 'Reviewed before it runs', text: 'An administrator approves each quiz before candidates can see it.' },
];

const SAMPLE_OPTIONS = ['Queue', 'Stack', 'Linked list', 'Binary tree'];
const SAMPLE_QUESTIONS = Array.from({ length: 12 }, (_, i) => ({ _id: i, options: SAMPLE_OPTIONS }));
const SAMPLE_ANSWERS = { 0: 'Queue', 1: 'Linked list', 2: 'Stack', 4: 'Queue', 5: 'Binary tree' };

/** One question to try, set with the exam screen's own components. */
const SampleQuestion = () => {
  const [answer, setAnswer] = useState();
  return (
    <div className="grid items-start gap-x-14 gap-y-8 rounded-card bg-surface p-5 shadow-card sm:p-10 lg:grid-cols-[72px_minmax(0,1fr)_232px]">
      <div className="flex items-end gap-4 lg:block" aria-hidden="true">
        <p className="font-serif text-[3.5rem] leading-[0.9] tracking-[-0.02em]">7</p>
        <p className="text-caption text-muted max-lg:flex max-lg:gap-x-3 lg:mt-4 lg:*:block"><span>of 12</span><span>2 marks</span></p>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-7 font-serif text-question">Which structure gives you the last item added first?</legend>
        <AnswerOptions name="sample-question" options={SAMPLE_OPTIONS.map((text) => ({ value: text, text }))} value={answer} onChange={setAnswer} />
      </fieldset>
      <div inert className="-ml-5 max-lg:hidden">
        <p className="mb-2 flex justify-between pl-5 text-card">Answer sheet <span className="text-caption text-muted">{answer ? 6 : 5} of 12</span></p>
        <QuestionPalette questions={SAMPLE_QUESTIONS} responses={{ ...SAMPLE_ANSWERS, 6: answer }} reviewMarks={{ 3: true, 5: true }} currentIndex={6} onSelect={() => {}} />
      </div>
    </div>
  );
};

const LandingPage = () => {
  const { user, login, adminMigrationNotice, sessionExpiredNotice } = useContext(AuthContext);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [contactSubject, setContactSubject] = useState('');

  if (user) return <Navigate to="/" />;

  const handleLogin = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'We couldn’t sign you in. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-10">
        <QuizSphereLogo />
        <nav aria-label="Main" className="-mr-2 flex items-center gap-1 text-sm sm:mr-0">
          {[['#features', 'Features'], ['#security', 'Security'], ['#contact', 'Contact']].map(([href, label]) => (
            <a key={href} href={href} className="hidden min-h-11 items-center px-3 text-ink-2 hover:text-ink md:inline-flex">{label}</a>
          ))}
          <ThemeToggle />
          <Button as={Link} to="/register" size="sm" className="ml-1 max-sm:hidden">Create account</Button>
        </nav>
      </header>

      <main>
        <div className="mx-auto grid max-w-[1360px] items-center gap-x-24 gap-y-10 px-4 pb-16 pt-8 sm:px-6 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_400px] lg:px-10 lg:pb-24 lg:pt-20">
          <div className="max-w-[44rem]">
            <h1 className="font-serif text-display">Every exam, from first question to <span className="highlight highlight-on highlight-title whitespace-nowrap">final score</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-7 text-ink-2">
              QuizSphere is where examiners build and schedule quizzes, candidates sit them without distraction, and everyone sees how each answer was marked.
            </p>
            <div className="mt-8 hidden gap-2 sm:flex">
              <Button as={Link} to="/register" variant="primary" size="lg">Create an account</Button>
              <Button as="a" href="#try" variant="ghost" size="lg">Try a question</Button>
            </div>
          </div>

          <section aria-labelledby="sign-in-title" className="rounded-card bg-surface p-5 shadow-card sm:p-8">
            <h2 id="sign-in-title" className="font-serif text-title">Sign in</h2>
            <p className="mt-0.5 text-sm text-muted">For candidates and examiners</p>

            <div className="mt-5 space-y-3 empty:hidden">
              {sessionExpiredNotice && <Alert tone="warning" title="Your session has expired">Please sign in again. Your last request was not saved.</Alert>}
              {adminMigrationNotice && <Alert title="Administrator sign-in has moved">Please use your admin portal address.</Alert>}
              {error && <Alert tone="danger">{error}</Alert>}
            </div>

            <form onSubmit={handleLogin} className="mt-5 space-y-4">
              <Field label="Email" required>
                <TextInput type="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="name@university.edu" />
              </Field>
              <Field
                label="Password"
                required
                labelEnd={<a href="#contact" onClick={() => setContactSubject('Password reset request')} className="link -my-3 inline-flex min-h-11 items-center text-caption">Forgot password?</a>}
              >
                <PasswordInput name="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </Field>
              <Button type="submit" variant="marker" size="lg" loading={loading} className="mt-2 w-full">{loading ? 'Signing in…' : 'Sign in'}</Button>
            </form>
            <p className="mt-5 text-sm text-muted">
              New to QuizSphere? <Link to="/register" className="link font-medium text-ink">Create an account</Link>
            </p>
          </section>
        </div>

        <section id="try" aria-label="Try a question" className="mx-auto max-w-[1360px] scroll-mt-4 px-4 sm:px-6 lg:px-10"><SampleQuestion /></section>

        <section id="features" className="mx-auto max-w-[1360px] scroll-mt-4 px-4 py-20 sm:px-6 lg:px-10 lg:py-32">
          <h2 className="max-w-2xl font-serif text-headline">One place for the whole exam</h2>
          <dl className="mt-12 border-t-[1.5px] border-ink">
            {FEATURES.map(({ title, text, sample }) => (
              <div key={title} className="grid items-center gap-x-16 gap-y-4 border-b border-line py-8 md:grid-cols-[1fr_1.3fr] lg:grid-cols-[1fr_1.5fr_1.1fr] lg:py-10">
                <dt className="self-start font-serif text-3xl leading-9">{title}</dt>
                <dd className="max-w-md self-start text-base leading-7 text-ink-2">{text}</dd>
                <dd aria-hidden="true" className="max-w-72 max-lg:hidden">{sample}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="security" className="bg-surface">
          <div className="mx-auto grid max-w-[1360px] gap-x-24 gap-y-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:px-10 lg:py-28">
            <h2 className="max-w-md font-serif text-headline">Fair for the candidate, reliable for the examiner</h2>
            <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:pt-2">
              {SAFEGUARDS.map(({ title, text }) => (
                <div key={title} className="border-t border-line pt-4">
                  <dt className="text-section">{title}</dt>
                  <dd className="mt-1 max-w-sm text-ink-2">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="contact" className="mx-auto grid max-w-[1360px] scroll-mt-4 gap-x-24 gap-y-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.4fr] lg:px-10 lg:py-28">
          <div>
            <h2 className="font-serif text-headline">Get in touch</h2>
            <p className="mb-8 mt-3 max-w-sm text-base text-ink-2">Questions, access problems or a forgotten password? Send us a message.</p>
            <div className="border-t-[1.5px] border-ink"><ContactLinks /></div>
          </div>
          <ContactForm key={contactSubject} defaults={contactSubject ? { subject: contactSubject } : undefined} />
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-6 text-caption text-muted sm:px-6 lg:px-10">
          <QuizSphereLogo size={20} />
          <p>© {new Date().getFullYear()} Saurav Pandey. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
