import React, { useEffect, useRef } from 'react';
import { SEMESTERS, academicOptions } from '../../../utils/academicOptions';
import { formatDateTime } from '../../admin/utils/adminMetrics';
import { Button, ChoiceList, Facts, Field, Panel, SelectInput, Steps, TextArea, TextInput } from '../../../components/ui';
import { WIZARD_STEPS } from '../utils/quizWizard';

const STEP_HELP = [
  'Name the quiz and choose the course it belongs to.',
  'Decide who can take it. Leave a field on “Any” to include everyone.',
  'Set how long candidates have. An administrator can also set the exam window later.',
  'Set what the quiz is worth, then check the summary.',
];

const DISTRIBUTIONS = [
  { value: 'equal', title: 'Equal marks', text: 'The total is split evenly between all questions.' },
  { value: 'individual', title: 'Marks per question', text: 'You set marks and penalties for every question.' },
];

const TargetSelect = ({ label, any, value, options, onChange }) => (
  <Field label={label}>
    <SelectInput value={value} onChange={onChange}>
      <option value="">{any}</option>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </SelectInput>
  </Field>
);

const QuizWizard = ({ wizard, courses, settings, isPending }) => {
  const { form, setField, step, goToStep, nextStep, errors, resetQuiz, saveQuiz } = wizard;
  const saving = isPending('quiz:create');
  const headingRef = useRef(null);
  const visitedStep = useRef(step);
  const formRef = useRef(null);
  const set = (name) => (e) => setField(name, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  const isLast = step === WIZARD_STEPS.length - 1;

  // Take keyboard and screen reader users to the new step, or to the first
  // field that needs fixing.
  useEffect(() => {
    if (visitedStep.current === step) return;
    visitedStep.current = step;
    headingRef.current?.focus();
  }, [step]);
  const errorCount = Object.keys(errors).length;
  useEffect(() => {
    if (errorCount > 0) formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [errorCount, step]);

  const courseName = form.isNewCourse ? form.newCourseName : courses.find((c) => c._id === form.course)?.name;
  const audience = [form.universityCampus, form.branch, form.semester && `Semester ${form.semester}`, form.section && `Section ${form.section}`].filter(Boolean).join(', ');
  const summary = [
    ['Title', form.title],
    ['Course', courseName],
    ['Audience', audience || 'Everyone'],
    ['Duration', `${form.duration} minutes`],
    ['Exam window', form.startTime || form.endTime ? `${form.startTime ? formatDateTime(form.startTime) : 'Open start'} to ${form.endTime ? formatDateTime(form.endTime) : 'open end'}` : 'Set later by an administrator'],
    ['Attempts', form.allowRetake ? 'Candidates can retake it' : 'One attempt'],
  ];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isLast) saveQuiz({ addQuestions: true });
    else nextStep();
  };

  return (
    <div className="max-w-[760px]">
      <Steps label="Steps" steps={WIZARD_STEPS.map(({ title }) => title)} current={step} onStep={goToStep} />
      <Panel className="mt-3">
        <form ref={formRef} onSubmit={handleSubmit} noValidate>
          <div key={step} className="animate-enter p-5 sm:p-8">
            <h2 ref={headingRef} tabIndex={-1} className="font-serif text-title outline-none"><span className="sr-only">Step {step + 1} of {WIZARD_STEPS.length}: </span>{WIZARD_STEPS[step].title}</h2>
            <p className="mt-1 text-sm text-muted">{STEP_HELP[step]}</p>

            {step === 0 && (
              <div className="mt-6 space-y-5">
                <Field label="Title" required error={errors.title}>
                  <TextInput value={form.title} onChange={set('title')} placeholder="Computer Networks: Midterm" />
                </Field>
                <div>
                  {form.isNewCourse ? (
                    <Field label="New course" required error={errors.newCourseName}>
                      <TextInput value={form.newCourseName} onChange={set('newCourseName')} placeholder="Name of the course" />
                    </Field>
                  ) : (
                    <Field label="Course" required error={errors.course}>
                      <SelectInput value={form.course} onChange={set('course')}>
                        {courses.length === 0 && <option value="">No courses yet</option>}
                        {courses.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                      </SelectInput>
                    </Field>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setField('isNewCourse', !form.isNewCourse)} className="-ml-3 mt-1">
                    {form.isNewCourse ? 'Choose an existing course' : 'Add a new course'}
                  </Button>
                </div>
                <Field label="Description" hint="Optional. Candidates read this before they start.">
                  <TextArea rows={3} value={form.description} onChange={set('description')} />
                </Field>
              </div>
            )}

            {step === 1 && (
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <TargetSelect label="Campus" any="Any campus" value={form.universityCampus} onChange={set('universityCampus')} options={academicOptions(settings, 'campus')} />
                <TargetSelect label="Branch" any="Any branch" value={form.branch} onChange={set('branch')} options={academicOptions(settings, 'branch')} />
                <TargetSelect label="Semester" any="Any semester" value={form.semester} onChange={set('semester')} options={SEMESTERS} />
                <TargetSelect label="Section" any="Any section" value={form.section} onChange={set('section')} options={academicOptions(settings, 'section')} />
              </div>
            )}

            {step === 2 && (
              <div className="mt-6 space-y-5">
                <Field label="Duration in minutes" required error={errors.duration} className="sm:max-w-56">
                  <TextInput type="number" inputMode="numeric" min="1" value={form.duration} onChange={set('duration')} />
                </Field>
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label="Exam opens" hint="Optional"><TextInput type="datetime-local" value={form.startTime} onChange={set('startTime')} /></Field>
                  <Field label="Exam closes" hint="Optional" error={errors.endTime}><TextInput type="datetime-local" value={form.endTime} onChange={set('endTime')} /></Field>
                </div>
                <label className="flex min-h-11 cursor-pointer items-start gap-3 border-y border-line py-4">
                  <input type="checkbox" checked={form.allowRetake} onChange={set('allowRetake')} className="mt-0.5 size-5 shrink-0 accent-ink" />
                  <span>
                    <span className="block text-card">Allow retakes</span>
                    <span className="block text-caption text-muted">Candidates can take the quiz again while it is open.</span>
                  </span>
                </label>
              </div>
            )}

            {step === 3 && (
              <div className="mt-6 space-y-6">
                <Field label="Total marks" required error={errors.totalMarks} className="sm:max-w-56">
                  <TextInput type="number" inputMode="numeric" min="1" value={form.totalMarks} onChange={set('totalMarks')} />
                </Field>
                <fieldset>
                  <legend className="mb-1.5 text-label">How marks are given</legend>
                  <ChoiceList name="markDistributionType" options={DISTRIBUTIONS} value={form.markDistributionType} onChange={set('markDistributionType')} />
                </fieldset>
                <div>
                  <h3 className="text-card">Summary</h3>
                  <Facts className="mt-1" rows={summary.map(([label, value]) => [label, value || 'Missing'])} />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-4 sm:px-8">
            {step === 0
              ? <Button variant="ghost" onClick={resetQuiz} disabled={saving} className="-ml-3 mr-auto">Clear form</Button>
              : <Button variant="ghost" onClick={() => goToStep(step - 1)} disabled={saving} className="-ml-3 mr-auto">Back</Button>}
            {isLast && <Button onClick={() => saveQuiz({ addQuestions: false })} disabled={saving} className="max-sm:flex-1">Save as draft</Button>}
            <Button type="submit" variant="primary" loading={saving} className="max-sm:flex-1">{isLast ? 'Save and add questions' : 'Continue'}</Button>
          </div>
        </form>
      </Panel>
    </div>
  );
};

export default QuizWizard;
