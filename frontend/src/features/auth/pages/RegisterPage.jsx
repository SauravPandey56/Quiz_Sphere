import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { fetchCourses } from '../../../services/courseService';
import { fetchSettings } from '../../../services/settingService';
import { updateProfileRequest } from '../../../services/profileService';
import QuizSphereLogo from '../../../components/logo/QuizSphereLogo';
import { ThemeToggle } from '../../../components/layout/AppShell';
import PasswordRules, { isValidPassword } from '../../../components/common/PasswordRules';
import { usePageTitle } from '../../../hooks/usePageTitle';
import { SEMESTERS, academicOptions, getCourseFieldState, normalizeCourses } from '../../../utils/academicOptions';
import { Alert, Button, ChoiceList, Field, PasswordInput, SelectInput, Steps, TextInput } from '../../../components/ui';

const ROLES = [
  { value: 'candidate', title: 'Candidate', text: 'Take exams and follow your progress' },
  { value: 'examiner', title: 'Examiner', text: 'Create, schedule and evaluate exams' },
];

const STEP_TITLES = { account: 'Your account', academic: 'Academic details', contact: 'Contact details' };

const RegisterPage = () => {
  usePageTitle('Create your account');
  const [step, setStep] = useState('account');
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', role: 'candidate',
    course: '', universityCampus: '', branch: '', semester: 1, section: '',
    contact: '', address: '',
  });
  const [confirmPassword, setConfirmPassword] = useState('');
  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [coursesError, setCoursesError] = useState('');
  const [settings, setSettings] = useState([]);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const formRef = useRef(null);
  const headingRef = useRef(null);

  const { register, updateUser } = useContext(AuthContext);
  const navigate = useNavigate();

  const loadAcademicData = useCallback(async () => {
    setCoursesLoading(true);
    setCoursesError('');
    const [coursesResult, settingsResult] = await Promise.allSettled([
      fetchCourses(),
      fetchSettings(),
    ]);

    if (coursesResult.status === 'fulfilled') {
      if (!Array.isArray(coursesResult.value)) {
        setCourses([]);
        setCoursesError('Could not load courses because the server returned an unexpected response.');
      } else {
        const validCourses = normalizeCourses(coursesResult.value);
        setCourses(validCourses);
        setFormData((prev) => {
          const stillValid = validCourses.some((c) => c._id === prev.course);
          if (stillValid) return prev;
          return { ...prev, course: validCourses[0]?._id || '' };
        });
      }
    } else {
      console.error('Course fetch failed', coursesResult.reason);
      setCourses([]);
      setCoursesError('Could not load courses. Check your connection or backend service and try again.');
    }

    if (settingsResult.status === 'fulfilled' && Array.isArray(settingsResult.value)) {
      setSettings(settingsResult.value);
    } else if (settingsResult.status === 'rejected') {
      console.error('Settings fetch failed', settingsResult.reason);
    }

    setCoursesLoading(false);
  }, []);

  useEffect(() => {
    loadAcademicData();
  }, [loadAcademicData]);

  const courseFieldState = getCourseFieldState({
    loading: coursesLoading,
    error: coursesError,
    courses,
    selectedCourse: formData.course,
  });

  // Examiners have no academic step.
  const steps = formData.role === 'examiner' ? ['account', 'contact'] : ['account', 'academic', 'contact'];
  const stepIndex = steps.indexOf(step);

  const optionsFor = (type) => academicOptions(settings, type);

  const bind = (name) => ({
    name,
    value: formData[name],
    onChange: (e) => {
      setFormData((prev) => ({ ...prev, [name]: e.target.value }));
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    },
  });

  const validate = () => {
    const next = {};
    if (step === 'account') {
      if (!formData.name.trim()) next.name = 'Enter your full name.';
      if (!formData.email.trim() || !formData.email.includes('@')) next.email = 'Enter a valid email address.';
      if (!isValidPassword(formData.password)) next.password = 'Your password needs everything on the list below.';
      if (formData.password !== confirmPassword) next.confirmPassword = 'The passwords do not match.';
    }
    if (step === 'academic') {
      if (coursesLoading) next.course = 'Courses are still loading. Please wait a moment.';
      else if (coursesError) next.course = 'Courses could not be loaded. Retry loading courses before continuing.';
      else if (!courses.some((c) => c._id === formData.course)) next.course = 'Choose your course.';
      if (!formData.universityCampus) next.universityCampus = 'Choose your campus.';
      if (!formData.branch) next.branch = 'Choose your branch.';
      if (!formData.section) next.section = 'Choose your section.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return false;
    }
    return true;
  };

  const goToStep = (id) => {
    setErrors({});
    setSubmitError('');
    setStep(id);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  };

  // The registration API does not take contact details, so they are saved to
  // the new account's profile. The account exists either way.
  const saveContactDetails = async () => {
    const contactNumber = formData.contact.trim();
    const address = formData.address.trim();
    if (!contactNumber && !address) return;
    try {
      updateUser(await updateProfileRequest({ contactNumber, address }));
    } catch (err) {
      console.error('Contact details were not saved', err);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting || !validate()) return;
    if (step !== steps.at(-1)) {
      goToStep(steps[stepIndex + 1]);
      return;
    }
    setSubmitError('');
    setIsSubmitting(true);
    try {
      const payload = { ...formData };
      if (payload.role !== 'candidate') delete payload.course;
      await register(payload);
      await saveContactDetails();
      navigate('/');
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'We couldn’t create your account. Check your details and try again.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-[1360px] items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-10">
        <Link to="/login" className="inline-flex min-h-11 items-center rounded-control" aria-label="QuizSphere home"><QuizSphereLogo /></Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button as={Link} size="sm" to="/login">Sign in</Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[600px] flex-1 px-4 pb-20 pt-6 sm:px-6 sm:pt-14">
        <h1 className="font-serif text-headline">Create your account</h1>

        <div className="mt-5"><Steps label="Registration progress" steps={steps.map((id) => STEP_TITLES[id])} current={stepIndex} /></div>

        <form ref={formRef} onSubmit={handleSubmit} noValidate className="mt-3 rounded-card bg-surface p-5 shadow-card sm:p-8">
          <h2 ref={headingRef} tabIndex={-1} className="mb-5 text-section">{STEP_TITLES[step]}</h2>
          {submitError && <Alert tone="danger" className="mb-5">{submitError}</Alert>}

          <div key={step} className="animate-enter">
            {step === 'account' && (
              <div className="space-y-5">
                <fieldset>
                  <legend className="mb-2 text-label">I am registering as</legend>
                  <ChoiceList name="role" options={ROLES} value={formData.role} onChange={bind('role').onChange} />
                </fieldset>
                <Field label="Full name" required error={errors.name}><TextInput {...bind('name')} type="text" autoComplete="name" /></Field>
                <Field label="Email" required error={errors.email}><TextInput {...bind('email')} type="email" autoComplete="email" placeholder="name@university.edu" /></Field>
                <div>
                  <Field label="Password" required error={errors.password}><PasswordInput {...bind('password')} autoComplete="new-password" /></Field>
                  <PasswordRules password={formData.password} />
                </div>
                <Field label="Confirm password" required error={errors.confirmPassword}>
                  <PasswordInput name="confirmPassword" value={confirmPassword} onChange={(e) => { setConfirmPassword(e.target.value); setErrors((prev) => ({ ...prev, confirmPassword: undefined })); }} autoComplete="new-password" />
                </Field>
              </div>
            )}

            {step === 'academic' && (
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field label="Course" required error={errors.course}>
                    <SelectInput {...bind('course')} disabled={courseFieldState.disabled}>
                      <option value="" disabled>{courseFieldState.placeholder}</option>
                      {courses.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                    </SelectInput>
                  </Field>
                  {courseFieldState.message && (
                    <Alert
                      tone={coursesError ? 'danger' : 'warning'}
                      className="mt-2"
                      action={courseFieldState.canRetry ? (
                        <Button size="sm" type="button" onClick={loadAcademicData}>Retry</Button>
                      ) : undefined}
                    >
                      {courseFieldState.message}
                    </Alert>
                  )}
                </div>
                <Field label="Campus" required error={errors.universityCampus} className="sm:col-span-2">
                  <SelectInput {...bind('universityCampus')}>
                    <option value="">Choose your campus</option>
                    {optionsFor('campus').map((c) => <option key={c} value={c}>{c}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Branch" required error={errors.branch} className="sm:col-span-2">
                  <SelectInput {...bind('branch')}>
                    <option value="">Choose your branch</option>
                    {optionsFor('branch').map((b) => <option key={b} value={b}>{b}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Semester" required>
                  <SelectInput {...bind('semester')}>
                    {SEMESTERS.map((s) => <option key={s} value={s}>Semester {s}</option>)}
                  </SelectInput>
                </Field>
                <Field label="Section" required error={errors.section}>
                  <SelectInput {...bind('section')}>
                    <option value="">Choose your section</option>
                    {optionsFor('section').map((s) => <option key={s} value={s}>Section {s}</option>)}
                  </SelectInput>
                </Field>
              </div>
            )}

            {step === 'contact' && (
              <div className="space-y-5">
                <p className="text-sm text-muted">Both are optional. You can add them, and a photo, in your profile later.</p>
                <Field label="Contact number"><TextInput {...bind('contact')} type="tel" autoComplete="tel" /></Field>
                <Field label="Address"><TextInput {...bind('address')} type="text" autoComplete="street-address" /></Field>
              </div>
            )}
          </div>

          <div className="mt-8 flex gap-2">
            {stepIndex > 0 && <Button size="lg" onClick={() => goToStep(steps[stepIndex - 1])} disabled={isSubmitting}>Back</Button>}
            {step === steps.at(-1)
              ? <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="flex-1">{isSubmitting ? 'Creating account…' : 'Create account'}</Button>
              : <Button type="submit" variant="primary" size="lg" className="flex-1">Continue</Button>}
          </div>
        </form>

        <p className="mt-6 text-sm text-muted">
          Already have an account? <Link to="/login" className="link font-medium text-ink">Sign in</Link>
        </p>
      </main>
    </div>
  );
};

export default RegisterPage;
