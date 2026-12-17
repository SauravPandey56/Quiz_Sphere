import React, { useMemo, useState } from 'react';
import { BookOpen, Building2, CalendarRange, GitBranch, LayoutGrid, Plus, Trash2, X } from 'lucide-react';
import {
  Button, DataState, EmptyState, IconButton, Panel, PanelHeader, SearchInput, Skeleton, TextInput,
} from '../components/ui/AdminUI';
import { matchesQuery } from '../utils/adminMetrics';

const OPTION_GROUPS = [
  { type: 'campus', label: 'Campus', icon: Building2, placeholder: 'e.g. Graphic Era, Dehradun' },
  { type: 'branch', label: 'Branch', icon: GitBranch, placeholder: 'e.g. Computer Science' },
  { type: 'semester', label: 'Semester', icon: CalendarRange, placeholder: 'e.g. 5' },
  { type: 'section', label: 'Section', icon: LayoutGrid, placeholder: 'e.g. B' },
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
          invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className="flex-1"
        />
        <Button type="submit" variant="primary" icon={Plus} loading={busy} className="shrink-0">{buttonLabel}</Button>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-[var(--adm-danger)] mt-1.5">{error}</p>}
    </form>
  );
};

const OptionGroup = ({ group, values, status, isPending, onAdd, onRemove }) => {
  const Icon = group.icon;
  return (
    <Panel className="flex flex-col">
      <PanelHeader
        title={group.label}
        description={`${values.length} ${values.length === 1 ? 'option' : 'options'} offered to candidates`}
        icon={Icon}
      />
      <div className="px-5 pb-5 space-y-4 flex-1 flex flex-col">
        <AddForm id={`adm-opt-${group.type}`} label={group.label} placeholder={group.placeholder} busy={isPending(`setting:create:${group.type}`)} onAdd={(value) => onAdd({ type: group.type, value })} />
        {status === 'loading' ? (
          <div className="flex flex-wrap gap-2" aria-busy="true">{[64, 92, 72].map((w) => <Skeleton key={w} className="h-8 rounded-full" style={{ width: w }} />)}</div>
        ) : values.length === 0 ? (
          <p className="text-xs text-[var(--adm-faint)]">No {group.label.toLowerCase()} options yet.</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label={`${group.label} options`}>
            {values.map((s) => (
              <li key={s._id} className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full bg-[var(--adm-surface-2)] border border-[var(--adm-border)] text-xs font-medium text-[var(--adm-text)] max-w-full">
                <span className="truncate">{s.value}</span>
                <button
                  type="button"
                  onClick={() => onRemove(s, group.label)}
                  disabled={isPending(`setting:delete:${s._id}`)}
                  aria-label={`Remove ${group.label.toLowerCase()} ${s.value}`}
                  className="w-6 h-6 shrink-0 rounded-full inline-flex items-center justify-center text-[var(--adm-faint)] hover:text-[var(--adm-danger)] hover:bg-[var(--adm-danger-soft)] disabled:opacity-50 transition-colors"
                >
                  <X size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
};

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
    <div className="adm-enter space-y-8">
      <section aria-labelledby="adm-cfg-targeting">
        <div className="mb-4">
          <h2 id="adm-cfg-targeting" className="adm-heading text-base font-bold text-[var(--adm-text)]">Academic targeting</h2>
          <p className="text-xs text-[var(--adm-muted)] mt-1">The campus, branch, semester and section choices candidates pick from and exams are targeted at.</p>
        </div>
        {status.settings === 'error' ? (
          <Panel><DataState status="error" onRetry={() => retry('settings')} /></Panel>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {OPTION_GROUPS.map((group) => (
              <OptionGroup
                key={group.type}
                group={group}
                values={grouped[group.type]}
                status={status.settings}
                isPending={isPending}
                onAdd={handleCreateSetting}
                onRemove={deleteSetting}
              />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="adm-cfg-courses">
        <div className="mb-4">
          <h2 id="adm-cfg-courses" className="adm-heading text-base font-bold text-[var(--adm-text)]">Courses</h2>
          <p className="text-xs text-[var(--adm-muted)] mt-1">Subjects examiners can create quizzes for.</p>
        </div>
        <Panel>
          <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-3">
            <AddForm id="adm-course-new" label="Course name" placeholder="e.g. Data Structures" busy={isPending('course:create')} onAdd={handleCreateCourse} buttonLabel="Add course" />
            {courses.length > 6 && <SearchInput value={courseQuery} onChange={setCourseQuery} placeholder="Filter courses" label="Filter courses" />}
          </div>
          <DataState
            status={status.courses}
            onRetry={() => retry('courses')}
            isEmpty={visibleCourses.length === 0}
            empty={courses.length === 0
              ? <EmptyState compact icon={BookOpen} title="No courses yet" description="Add the first course so examiners can create quizzes." />
              : <EmptyState compact icon={BookOpen} title="No courses match" />}
          >
            <ul className="border-t border-[var(--adm-border)] grid grid-cols-1 md:grid-cols-2 max-h-[480px] overflow-y-auto adm-scroll" aria-label="Courses">
              {visibleCourses.map((course) => {
                const used = quizCountByCourse.get(String(course._id)) || 0;
                return (
                  <li key={course._id} className="flex items-center gap-3 px-5 py-3 border-b border-[var(--adm-border)] md:odd:border-r hover:bg-[var(--adm-surface-2)] transition-colors">
                    <span className="w-8 h-8 shrink-0 rounded-[var(--adm-radius-sm)] bg-[var(--adm-info-soft)] text-[var(--adm-info)] inline-flex items-center justify-center"><BookOpen size={15} aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-[var(--adm-text)] truncate">{course.name}</span>
                      <span className="block text-[11px] text-[var(--adm-muted)]">{used} {used === 1 ? 'quiz' : 'quizzes'}</span>
                    </span>
                    <IconButton icon={Trash2} tone="danger" size="sm" label={`Delete course ${course.name}`} disabled={isPending(`course:delete:${course._id}`)} onClick={() => deleteCourse(course)} />
                  </li>
                );
              })}
            </ul>
          </DataState>
        </Panel>
      </section>
    </div>
  );
};

export default SettingsSection;
