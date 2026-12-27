import React, { useEffect, useRef, useState } from 'react';
import { correctAcademicDetails, fetchAcademicDetailHistory } from '../services/adminService';
import { Button, Dialog, Field, SelectInput, Skeleton, TextArea, TextInput } from '../../../components/ui';
import { formatDateTime } from '../utils/adminMetrics';

const FIELDS = [
  { key: 'universityCampus', label: 'Campus' },
  { key: 'branch', label: 'Branch' },
  { key: 'section', label: 'Section' },
];

const FIELD_LABELS = { universityCampus: 'Campus', branch: 'Branch', semester: 'Semester', section: 'Section' };
const show = (value) => (value === null || value === undefined || value === '' ? '–' : String(value));

// E-07: admin-only correction of a candidate's campus/branch/semester/section.
// Every change needs a reason and is recorded in the audit history shown below.
// The dialog is portaled (Dialog) so it sits above the page.
const AcademicDetailsDialog = ({ user, onClose, onSaved }) => {
  const [form, setForm] = useState({
    universityCampus: user.universityCampus || '',
    branch: user.branch || '',
    semester: user.semester ? String(user.semester) : '',
    section: user.section || '',
    reason: '',
  });
  const [history, setHistory] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    let active = true;
    fetchAcademicDetailHistory(user._id)
      .then((entries) => { if (active) setHistory(entries); })
      .catch(() => { if (active) setHistory([]); });
    return () => { active = false; };
  }, [user._id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    // Same 3-character minimum the field enforced before (minLength={3}).
    if (form.reason.trim().length < 3) {
      setError('Give a reason of at least 3 characters; it is stored in the audit history.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await correctAcademicDetails(user._id, {
        universityCampus: form.universityCampus,
        branch: form.branch,
        semester: form.semester === '' ? null : Number(form.semester),
        section: form.section,
        reason: form.reason,
      });
      onSaved();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update academic details.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <Dialog
      open
      onClose={onClose}
      busy={saving}
      title="Academic details"
      description={`${user.name}, ${user.email}`}
      size="lg"
      footer={(
        <>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" type="submit" form="academic-form" loading={saving}>Save changes</Button>
        </>
      )}
    >
      <p className="text-sm text-muted mb-5">
        These fields decide which exams the candidate can take. Candidates cannot change them themselves; every change here is recorded with your name and reason.
      </p>

      <form id="academic-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {FIELDS.map(({ key, label }) => (
            <Field key={key} label={label}>
              <TextInput maxLength={100} value={form[key]} onChange={set(key)} data-autofocus={key === 'universityCampus' ? true : undefined} />
            </Field>
          ))}
          <Field label="Semester">
            <SelectInput value={form.semester} onChange={set('semester')}>
              <option value="">Not set</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={String(n)}>{n}</option>)}
            </SelectInput>
          </Field>
        </div>
        <Field label="Reason for the change" required hint="3–500 characters. Stored in the audit history.">
          <TextArea required minLength={3} maxLength={500} rows={2} value={form.reason} onChange={set('reason')} placeholder="e.g. Transferred to section B (registrar ref. 1234)" />
        </Field>
        {error && <p role="alert" className="text-sm text-danger ">{error}</p>}
      </form>

      <section className="mt-6 pt-5 border-t border-line" aria-labelledby="ac-history">
        <h3 id="ac-history" className="mb-2 text-label">
          Change history
        </h3>
        {history === null && <div className="space-y-2" aria-busy="true" aria-label="Loading history"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>}
        {history && history.length === 0 && <p className="text-caption text-muted">No corrections recorded</p>}
        {history && history.length > 0 && (
          <ol className="max-h-56 divide-y divide-line overflow-y-auto scroll-thin">
            {history.map((entry) => (
              <li key={entry._id} className="py-3 text-caption">
                <p className="text-muted">{formatDateTime(entry.createdAt)}, {entry.actor?.name || 'System'}</p>
                <p className="text-ink mt-0.5">
                  {entry.changes.map((c) => `${FIELD_LABELS[c.field] || c.field}: ${show(c.from)} → ${show(c.to)}`).join('; ')}
                </p>
                {entry.reason && <p className="text-ink-2 mt-0.5">“{entry.reason}”</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </Dialog>
  );
};

export default AcademicDetailsDialog;
