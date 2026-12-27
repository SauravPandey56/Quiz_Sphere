import React, { useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  Button, DataState, EmptyState, ErrorState, IconButton, SearchInput, Section, Skeleton, TextInput,
} from '../../../components/ui';
import { matchesQuery } from '../utils/adminMetrics';

const OPTION_GROUPS = [
  { type: 'campus', label: 'Campus', placeholder: 'e.g. Graphic Era, Dehradun' },
  { type: 'branch', label: 'Branch', placeholder: 'e.g. Computer Science' },
  { type: 'semester', label: 'Semester', placeholder: 'e.g. 5' },
  { type: 'section', label: 'Section', placeholder: 'e.g. B' },
];

/** Inline "add" form shared by option groups and courses. */
const AddForm = ({ id, label, placeholder, onAdd, busy, buttonLabel = 'Add' }) => {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) { setError(`Enter a ${label.toLowerCase()} first.`); return; }
    setError('');
    const ok = await onAdd(trimmed);
    if (ok) setValue('');
  };
  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={id} className="sr-only">New {label.toLowerCase()}</label>
      <div className="flex gap-2">
        <TextInput
          id={id}
          value={value}
          onChange={(e) => { setValue(e.target.value); if (error) setError(''); }}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="flex-1"
        />
        <Button type="submit" loading={busy} className="shrink-0">{buttonLabel}</Button>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="text-caption text-danger mt-1.5">{error}</p>}
    </form>
  );
};

const OptionGroup = ({ group, values, status, isPending, onAdd, onRemove }) => (
  <div className="grid gap-x-10 gap-y-4 py-7 md:grid-cols-[160px_minmax(0,1fr)] lg:grid-cols-[200px_minmax(0,1fr)_320px]">
    <div>
      <h3 className="text-card">{group.label}</h3>
      <p className="text-caption text-muted">{values.length} {values.length === 1 ? 'option' : 'options'}</p>
    </div>
    {status === 'loading' ? (
      <div className="flex flex-wrap gap-2" aria-busy="true">{[64, 92, 72].map((w) => <Skeleton key={w} className="h-8" style={{ width: w }} />)}</div>
    ) : values.length === 0 ? (
      <p className="text-sm text-muted">No {group.label.toLowerCase()} options yet</p>
    ) : (
      <ul className="flex flex-wrap content-start gap-2" aria-label={`${group.label} options`}>
        {values.map((s) => (
          <li key={s._id} className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-control border border-line-2 bg-surface pl-3 text-sm">
            <span className="min-w-0 break-words py-1">{s.value}</span>
            <button
              type="button"
              onClick={() => onRemove(s, group.label)}
              disabled={isPending(`setting:delete:${s._id}`)}
              aria-label={`Remove ${group.label.toLowerCase()} ${s.value}`}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-muted hover:text-danger disabled:opacity-50 max-md:size-11 pointer-coarse:size-11"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    )}
    <div className="md:col-start-2 lg:col-start-auto">
      <AddForm id={`opt-${group.type}`} label={group.label} placeholder={group.placeholder} busy={isPending(`setting:create:${group.type}`)} onAdd={(value) => onAdd({ type: group.type, value })} />
    </div>
  </div>
);

const SettingsSection = ({ settings, courses, quizzes, status, retry, isPending, handleCreateSetting, deleteSetting, handleCreateCourse, deleteCourse }) => {
  const [courseQuery, setCourseQuery] = useState('');

  const grouped = useMemo(() => Object.fromEntries(OPTION_GROUPS.map((g) => [
    g.type,
    settings.filter((s) => s.type === g.type).sort((a, b) => String(a.value).localeCompare(String(b.value), undefined, { numeric: true })),
  ])), [settings]);

  const quizCountByCourse = useMemo(() => {
    const map = new Map();
    for (const q of quizzes) {
      const id = String(typeof q.course === 'object' ? q.course?._id : q.course);
      map.set(id, (map.get(id) || 0) + 1);
    }
    return map;
  }, [quizzes]);

  const visibleCourses = useMemo(
    () => courses.filter((c) => matchesQuery(courseQuery, c.name)).sort((a, b) => a.name.localeCompare(b.name)),
    [courses, courseQuery],
  );

  return (
    <div className="space-y-14">
      <Section title="Academic options" description="What candidates choose from, and what exams are targeted at">
        {status.settings === 'error' ? <ErrorState onRetry={() => retry('settings')} /> : (
          <div className="divide-y divide-line">
            {OPTION_GROUPS.map((group) => (
              <OptionGroup key={group.type} group={group} values={grouped[group.type]} status={status.settings} isPending={isPending} onAdd={handleCreateSetting} onRemove={deleteSetting} />
            ))}
          </div>
        )}
      </Section>

      <Section title="Courses" description="Subjects examiners can create quizzes for">
        <div className="grid grid-cols-1 gap-3 py-6 lg:grid-cols-2 lg:gap-x-12">
          <AddForm id="course-new" label="Course name" placeholder="e.g. Data Structures" busy={isPending('course:create')} onAdd={handleCreateCourse} buttonLabel="Add course" />
          {courses.length > 6 && <SearchInput value={courseQuery} onChange={setCourseQuery} placeholder="Filter courses" label="Filter courses" />}
        </div>
        <DataState
          status={status.courses}
          onRetry={() => retry('courses')}
          isEmpty={visibleCourses.length === 0}
          empty={courses.length === 0
            ? <EmptyState compact title="No courses yet" description="Add the first course so examiners can create quizzes." />
            : <EmptyState compact title="No courses match" />}
        >
          <ul className="grid grid-cols-1 gap-x-12 md:grid-cols-2" aria-label="Courses">
            {visibleCourses.map((course) => {
              const used = quizCountByCourse.get(String(course._id)) || 0;
              return (
                <li key={course._id} className="flex items-center gap-4 border-t border-line py-2">
                  <span className="min-w-0 flex-1 break-words text-card">{course.name}</span>
                  <span className="text-caption text-muted">{used} {used === 1 ? 'quiz' : 'quizzes'}</span>
                  <IconButton icon={Trash2} tone="danger" size="sm" label={`Delete course ${course.name}`} disabled={isPending(`course:delete:${course._id}`)} onClick={() => deleteCourse(course)} />
                </li>
              );
            })}
          </ul>
        </DataState>
      </Section>
    </div>
  );
};

export default SettingsSection;
