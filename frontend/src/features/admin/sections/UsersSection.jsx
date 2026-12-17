import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban, CheckCircle2, Circle, Eye, EyeOff, GraduationCap, Mail, ShieldCheck, Trash2, UserPlus, Users, X,
} from 'lucide-react';
import {
  Avatar, Badge, Button, DataState, EmptyState, Field, IconButton, MobileCard, Pagination, Panel, SearchInput, Segmented,
  SelectInput, Table, Td, Th, TextInput, Tr,
} from '../components/ui/AdminUI';
import { AdminDialog } from '../components/ui/AdminDialog';
import AcademicDetailsDialog from '../components/AcademicDetailsDialog';
import { formatDateTime, matchesQuery, paginate } from '../utils/adminMetrics';

const PAGE_SIZE = 15;

const ROLE_META = {
  admin: { label: 'Admin', tone: 'gold', icon: ShieldCheck },
  examiner: { label: 'Examiner', tone: 'primary' },
  candidate: { label: 'Candidate', tone: 'neutral' },
};

// Same rules the server enforces for accounts created here (see backend
// validatePassword / user.service); shown as a live checklist.
const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'A lowercase letter', test: (p) => /[a-z]/.test(p) },
  { label: 'An uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { label: 'A number', test: (p) => /\d/.test(p) },
  { label: 'A symbol (e.g. ! @ # $)', test: (p) => /[!@#$%^&*()_+~`|}{[\]:;?><,./=-]/.test(p) },
];

const isActive = (u) => u.isActive !== false;
const academicLine = (u) => [u.universityCampus, u.branch, u.semester ? `Sem ${u.semester}` : null, u.section ? `Sec ${u.section}` : null].filter(Boolean).join(' · ');

const RoleBadge = ({ role }) => {
  const meta = ROLE_META[role] || { label: role || 'Unknown', tone: 'neutral' };
  return <Badge tone={meta.tone} icon={meta.icon}>{meta.label}</Badge>;
};

const StatusBadge = ({ user }) => (isActive(user)
  ? <Badge tone="success" dot>Active</Badge>
  : <Badge tone="danger" icon={Ban}>Blocked</Badge>);

/* ------------------------------------------------------- create user dialog */

const CreateUserDialog = ({ onClose, onCreate, busy, courses = [] }) => {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'candidate', course: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState('');

  const errors = {
    name: form.name.trim() ? '' : 'Enter the person’s name.',
    email: EMAIL_RE.test(form.email.trim()) ? '' : 'Enter a valid email address.',
    password: PASSWORD_RULES.every((r) => r.test(form.password)) ? '' : 'The password does not meet every rule below.',
    // The user model requires a course for candidates; without it the server
    // rejects the account ("Invalid value for: course").
    course: form.role !== 'candidate' || form.course ? '' : 'Choose the candidate’s course.',
  };
  const valid = !errors.name && !errors.email && !errors.password && !errors.course;
  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setServerError(''); };

  const submit = async (e) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    const { course, ...rest } = form;
    const payload = { ...rest, name: form.name.trim(), email: form.email.trim() };
    if (form.role === 'candidate') payload.course = course;
    const result = await onCreate(payload);
    if (result?.ok) onClose();
    else if (result?.message) setServerError(result.message);
  };

  return (
    <AdminDialog
      open
      onClose={onClose}
      busy={busy}
      icon={UserPlus}
      title="Add user"
      description="Create a candidate or examiner account. Administrator accounts cannot be created here."
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" type="submit" form="adm-create-user" loading={busy} icon={UserPlus}>Create user</Button>
        </>
      )}
    >
      <form id="adm-create-user" onSubmit={submit} noValidate className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full name" htmlFor="adm-cu-name" required error={touched && errors.name}>
            <TextInput id="adm-cu-name" value={form.name} onChange={set('name')} autoComplete="off" data-autofocus invalid={touched && Boolean(errors.name)} />
          </Field>
          <Field label="Role" htmlFor="adm-cu-role" required>
            <SelectInput id="adm-cu-role" value={form.role} onChange={set('role')}>
              <option value="candidate">Candidate</option>
              <option value="examiner">Examiner</option>
            </SelectInput>
          </Field>
        </div>
        {form.role === 'candidate' && (
          <Field label="Course" htmlFor="adm-cu-course" required error={touched && errors.course} hint={courses.length === 0 ? 'Add a course under System Configuration first.' : undefined}>
            <SelectInput id="adm-cu-course" value={form.course} onChange={set('course')} aria-invalid={touched && Boolean(errors.course) ? true : undefined}>
              <option value="">Select a course</option>
              {[...courses].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </SelectInput>
          </Field>
        )}
        <Field label="Email" htmlFor="adm-cu-email" required error={touched && errors.email}>
          <TextInput id="adm-cu-email" type="email" value={form.email} onChange={set('email')} autoComplete="off" invalid={touched && Boolean(errors.email)} />
        </Field>
        <Field label="Temporary password" htmlFor="adm-cu-password" required error={touched && errors.password}>
          <div className="relative">
            <TextInput
              id="adm-cu-password"
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={set('password')}
              autoComplete="new-password"
              className="pr-10"
              invalid={touched && Boolean(errors.password)}
              aria-describedby="adm-cu-password-rules"
            />
            <IconButton
              icon={showPassword ? EyeOff : Eye}
              label={showPassword ? 'Hide password' : 'Show password'}
              size="sm"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-1 top-1/2 -translate-y-1/2"
            />
          </div>
        </Field>
        <ul id="adm-cu-password-rules" className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(form.password);
            return (
              <li key={rule.label} className={`flex items-center gap-1.5 text-xs ${ok ? 'text-[var(--adm-success)]' : 'text-[var(--adm-muted)]'}`}>
                {ok ? <CheckCircle2 size={13} aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
                {rule.label}<span className="sr-only">{ok ? ' (met)' : ' (not met)'}</span>
              </li>
            );
          })}
        </ul>
        {serverError && <p role="alert" className="text-sm text-[var(--adm-danger)]">{serverError}</p>}
      </form>
    </AdminDialog>
  );
};

/* ------------------------------------------------------ user details dialog */

const DetailRow = ({ label, children }) => (
  <div className="grid grid-cols-[110px_1fr] gap-3 py-2.5 border-b border-[var(--adm-border)] last:border-b-0 text-sm">
    <dt className="text-[var(--adm-muted)] text-xs pt-0.5">{label}</dt>
    <dd className="text-[var(--adm-text)] min-w-0 break-words">{children}</dd>
  </div>
);

const UserDetailsDialog = ({ user, onClose, onAcademic, onToggleBlock, onDelete, isPending }) => {
  const protectedAdmin = user.role === 'admin';
  return (
    <AdminDialog
      open
      onClose={onClose}
      title={user.name}
      description={user.email}
      footer={protectedAdmin ? <Button onClick={onClose}>Close</Button> : (
        <>
          <Button variant="ghost" icon={Trash2} className="sm:mr-auto text-[var(--adm-danger)] hover:text-[var(--adm-danger)] hover:bg-[var(--adm-danger-soft)]" loading={isPending(`user:delete:${user._id}`)} onClick={() => onDelete(user)}>Delete user</Button>
          {user.role === 'candidate' && <Button icon={GraduationCap} onClick={() => onAcademic(user)}>Academic details</Button>}
          <Button variant={isActive(user) ? 'warning-soft' : 'success-soft'} icon={isActive(user) ? Ban : CheckCircle2} loading={isPending(`user:block:${user._id}`)} onClick={() => onToggleBlock(user)}>
            {isActive(user) ? 'Block access' : 'Restore access'}
          </Button>
        </>
      )}
    >
      <div className="flex items-center gap-3 mb-4">
        <Avatar name={user.name} size={48} tone={user.role === 'admin' ? 'gold' : 'primary'} />
        <div className="flex flex-wrap gap-1.5">
          <RoleBadge role={user.role} />
          <StatusBadge user={user} />
        </div>
      </div>
      <dl>
        <DetailRow label="Email"><a className="text-[var(--adm-primary)] hover:underline inline-flex items-center gap-1" href={`mailto:${user.email}`}><Mail size={13} aria-hidden="true" />{user.email}</a></DetailRow>
        {user.role === 'candidate' && (
          <>
            <DetailRow label="Campus">{user.universityCampus || '—'}</DetailRow>
            <DetailRow label="Branch">{user.branch || '—'}</DetailRow>
            <DetailRow label="Semester">{user.semester || '—'}</DetailRow>
            <DetailRow label="Section">{user.section || '—'}</DetailRow>
          </>
        )}
        {user.course && <DetailRow label="Course">{typeof user.course === 'object' ? user.course.name : user.course}</DetailRow>}
        {user.createdAt && <DetailRow label="Joined">{formatDateTime(user.createdAt)}</DetailRow>}
      </dl>
      {protectedAdmin && (
        <p className="mt-4 text-xs text-[var(--adm-muted)] flex items-start gap-1.5">
          <ShieldCheck size={14} className="shrink-0 text-[var(--adm-gold)]" aria-hidden="true" />
          The primary administrator is managed from the server configuration and cannot be blocked or deleted here.
        </p>
      )}
    </AdminDialog>
  );
};

/* ----------------------------------------------------------------- section */

const UsersSection = ({ users, courses = [], status, retry, isPending, handleCreateUser, toggleBlockUser, removeUser, refreshData }) => {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('all');
  const [state, setState] = useState('all');
  const [sort, setSort] = useState('name');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [detailsId, setDetailsId] = useState(null);
  const [academicUser, setAcademicUser] = useState(null);

  const counts = useMemo(() => {
    const c = { all: users.length, candidate: 0, examiner: 0, admin: 0, active: 0, blocked: 0 };
    for (const u of users) {
      if (c[u.role] !== undefined) c[u.role] += 1;
      if (isActive(u)) c.active += 1; else c.blocked += 1;
    }
    return c;
  }, [users]);

  const filtered = useMemo(() => {
    const rows = users.filter((u) => (role === 'all' || u.role === role)
      && (state === 'all' || (state === 'active' ? isActive(u) : !isActive(u)))
      && matchesQuery(query, u.name, u.email, u.universityCampus, u.branch, u.section));
    const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' });
    const time = (u) => (u.createdAt ? new Date(u.createdAt).getTime() : 0);
    const sorters = {
      name: byName,
      newest: (a, b) => time(b) - time(a) || byName(a, b),
      oldest: (a, b) => time(a) - time(b) || byName(a, b),
    };
    return rows.sort(sorters[sort]);
  }, [users, role, state, query, sort]);

  useEffect(() => { setPage(1); }, [query, role, state, sort]);

  const pageData = paginate(filtered, page, PAGE_SIZE);
  const details = detailsId ? users.find((u) => u._id === detailsId) : null;
  const hasCreatedAt = users.some((u) => u.createdAt);
  const filtersActive = query || role !== 'all' || state !== 'all';
  const clearFilters = () => { setQuery(''); setRole('all'); setState('all'); };

  const rowActions = (u) => (
    <div className="flex items-center justify-end gap-0.5">
      {u.role === 'candidate' && <IconButton icon={GraduationCap} tone="primary" label={`Academic details for ${u.name}`} onClick={() => setAcademicUser(u)} />}
      {u.role !== 'admin' && (
        <>
          <IconButton
            icon={isActive(u) ? Ban : CheckCircle2}
            tone={isActive(u) ? 'warning' : 'success'}
            label={isActive(u) ? `Block ${u.name}` : `Restore access for ${u.name}`}
            disabled={isPending(`user:block:${u._id}`)}
            onClick={() => toggleBlockUser(u)}
          />
          <IconButton icon={Trash2} tone="danger" label={`Delete ${u.name}`} disabled={isPending(`user:delete:${u._id}`)} onClick={() => removeUser(u)} />
        </>
      )}
    </div>
  );

  const nameCell = (u) => (
    <button type="button" onClick={() => setDetailsId(u._id)} className="flex items-center gap-3 min-w-0 text-left group">
      <Avatar name={u.name} size={36} tone={u.role === 'admin' ? 'gold' : 'primary'} />
      <span className="min-w-0">
        <span className="block font-semibold text-[var(--adm-text)] truncate group-hover:text-[var(--adm-primary)] transition-colors">{u.name}</span>
        <span className="block text-xs text-[var(--adm-muted)] truncate">{u.email}</span>
      </span>
    </button>
  );

  return (
    <div className="adm-enter space-y-4">
      <Panel>
        <div className="@container p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex flex-col @3xl:flex-row @3xl:items-center gap-2">
            <SearchInput value={query} onChange={setQuery} placeholder="Search name, email, campus or branch" label="Search users" className="flex-1 @3xl:max-w-sm" />
            <div className="grid grid-cols-2 @lg:grid-cols-[1fr_1fr_auto] @3xl:flex gap-2 @3xl:ml-auto">
              <label className="sr-only" htmlFor="adm-user-state">Account status</label>
              <SelectInput id="adm-user-state" value={state} onChange={(e) => setState(e.target.value)} className="@3xl:w-auto @3xl:min-w-[150px]">
                <option value="all">Any status</option>
                <option value="active">Active ({counts.active})</option>
                <option value="blocked">Blocked ({counts.blocked})</option>
              </SelectInput>
              <label className="sr-only" htmlFor="adm-user-sort">Sort users</label>
              <SelectInput id="adm-user-sort" value={sort} onChange={(e) => setSort(e.target.value)} className="@3xl:w-auto @3xl:min-w-[150px]">
                <option value="name">Name (A–Z)</option>
                {hasCreatedAt && <option value="newest">Newest first</option>}
                {hasCreatedAt && <option value="oldest">Oldest first</option>}
              </SelectInput>
              <Button variant="primary" icon={UserPlus} onClick={() => setCreating(true)} className="col-span-2 @lg:col-span-1">Add user</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Role"
              value={role}
              onChange={setRole}
              options={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'candidate', label: 'Candidates', count: counts.candidate },
                { value: 'examiner', label: 'Examiners', count: counts.examiner },
                // /api/users does not list the primary admin; only offer the
                // filter when the list actually contains admins.
                ...(counts.admin > 0 ? [{ value: 'admin', label: 'Admins', count: counts.admin }] : []),
              ]}
            />
            {filtersActive && <Button size="sm" variant="ghost" icon={X} onClick={clearFilters}>Clear filters</Button>}
          </div>
        </div>

        <DataState
          status={status.users}
          onRetry={() => retry('users')}
          isEmpty={filtered.length === 0}
          empty={users.length === 0
            ? <EmptyState icon={Users} title="No users yet" description="Add the first candidate or examiner." action={<Button size="sm" variant="primary" icon={UserPlus} onClick={() => setCreating(true)}>Add user</Button>} />
            : <EmptyState icon={Users} title="No users match these filters" description="Try a different search or clear the filters." action={<Button size="sm" onClick={clearFilters}>Clear filters</Button>} />}
        >
          <div className="@container">
          {/* Table when the panel is wide enough, cards otherwise */}
          <div className="hidden @2xl:block">
            <Table caption="Users">
              <thead>
                <tr>
                  <Th>User</Th>
                  <Th>Role</Th>
                  <Th className="hidden @4xl:table-cell">Academic details</Th>
                  <Th>Status</Th>
                  <Th align="right"><span className="sr-only">Actions</span></Th>
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((u) => (
                  <Tr key={u._id}>
                    <Td className="max-w-[320px]">{nameCell(u)}</Td>
                    <Td><RoleBadge role={u.role} /></Td>
                    <Td className="hidden @4xl:table-cell text-xs text-[var(--adm-text-2)] max-w-[260px] truncate">{u.role === 'candidate' ? (academicLine(u) || <span className="text-[var(--adm-faint)]">Not set</span>) : <span className="text-[var(--adm-faint)]">—</span>}</Td>
                    <Td><StatusBadge user={u} /></Td>
                    <Td align="right">{rowActions(u)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </div>
          {/* Cards on phones */}
          <ul className="@2xl:hidden border-t border-[var(--adm-border)]" aria-label="Users">
            {pageData.rows.map((u) => (
              <MobileCard key={u._id}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">{nameCell(u)}</div>
                  {rowActions(u)}
                </div>
                <div className="mt-2.5 pl-12 flex flex-wrap items-center gap-1.5">
                  <RoleBadge role={u.role} />
                  <StatusBadge user={u} />
                </div>
                {u.role === 'candidate' && academicLine(u) && <p className="mt-1.5 pl-12 text-xs text-[var(--adm-muted)]">{academicLine(u)}</p>}
              </MobileCard>
            ))}
          </ul>
          </div>
          <Pagination page={pageData.page} pageCount={pageData.pageCount} total={pageData.total} pageSize={PAGE_SIZE} onPage={setPage} itemLabel="users" />
        </DataState>
      </Panel>

      {creating && <CreateUserDialog onClose={() => setCreating(false)} onCreate={handleCreateUser} busy={isPending('user:create')} courses={courses} />}
      {details && !academicUser && (
        <UserDetailsDialog
          user={details}
          onClose={() => setDetailsId(null)}
          onAcademic={(u) => setAcademicUser(u)}
          onToggleBlock={toggleBlockUser}
          onDelete={async (u) => { if (await removeUser(u)) setDetailsId(null); }}
          isPending={isPending}
        />
      )}
      {academicUser && (
        <AcademicDetailsDialog
          user={academicUser}
          onClose={() => setAcademicUser(null)}
          onSaved={() => { setAcademicUser(null); refreshData(); }}
        />
      )}
    </div>
  );
};

export default UsersSection;
