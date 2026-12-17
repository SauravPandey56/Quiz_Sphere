import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, X, Loader2, CheckCircle2, AlertCircle, FileText } from 'lucide-react';
import {
  BULK_FORMAT_EXAMPLE,
  MAX_BULK_IMPORT,
  parseBulkQuestions,
  removeEntriesFromText,
} from '../../utils/bulkQuestionImport';

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Character offsets of a 1-based, inclusive line range, for selecting a block.
const lineRangeToOffsets = (text, startLine, endLine) => {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let start = 0;
  for (let i = 0; i < startLine - 1 && i < lines.length; i += 1) start += lines[i].length + 1;
  let end = start;
  for (let i = startLine - 1; i < endLine && i < lines.length; i += 1) end += lines[i].length + 1;
  return [start, Math.max(start, end - 1)];
};

const BulkImportDialog = ({
  isOpen,
  text,
  onTextChange,
  markDistributionType,
  isImporting,
  onImport,
  onClose,
}) => {
  const textareaRef = useRef(null);
  const importLockRef = useRef(false);
  const [importError, setImportError] = useState('');
  const [notice, setNotice] = useState('');
  // Errors the server reported for specific entries, keyed by start line.
  const [serverErrors, setServerErrors] = useState({});

  const parsed = useMemo(
    () => parseBulkQuestions(text, markDistributionType),
    [text, markDistributionType]
  );
  const entries = useMemo(
    () =>
      parsed.entries.map((entry) => {
        const extra = serverErrors[entry.startLine];
        return extra
          ? { ...entry, errors: [...entry.errors, extra], isValid: false }
          : entry;
      }),
    [parsed, serverErrors]
  );
  const validEntries = entries.filter((e) => e.isValid);
  const invalidCount = entries.length - validEntries.length;
  const importBatch = validEntries.slice(0, MAX_BULK_IMPORT);

  useEffect(() => {
    if (!isOpen) return;
    textareaRef.current?.focus();
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isImporting) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isImporting, onClose]);

  if (!isOpen) return null;

  const handleChange = (value) => {
    setImportError('');
    setNotice('');
    setServerErrors({});
    onTextChange(value);
  };

  const focusEntry = (entry) => {
    const el = textareaRef.current;
    if (!el) return;
    const [start, end] = lineRangeToOffsets(text, entry.startLine, entry.endLine);
    el.focus();
    el.setSelectionRange(start, end);
    // Scroll roughly to the block.
    const lineHeight = parseFloat(getComputedStyle(el).lineHeight) || 18;
    el.scrollTop = Math.max(0, (entry.startLine - 2) * lineHeight);
  };

  const handleImport = async () => {
    if (importLockRef.current || isImporting || importBatch.length === 0) return;
    importLockRef.current = true;
    setImportError('');
    setNotice('');
    try {
      const result = await onImport(importBatch.map((e) => e.payload));
      if (result?.ok) {
        const remaining = removeEntriesFromText(text, importBatch);
        setServerErrors({});
        onTextChange(remaining);
        if (!remaining) {
          onClose();
          return;
        }
        const left = entries.length - importBatch.length;
        setNotice(
          `Imported ${result.count} question${result.count === 1 ? '' : 's'}. ${left} ${
            left === 1 ? 'entry still needs' : 'entries still need'
          } attention below.`
        );
      } else {
        setImportError(result?.message || 'Import failed. Your pasted text is still here.');
        if (Array.isArray(result?.errors) && result.errors.length > 0) {
          const mapped = {};
          result.errors.forEach(({ index, message }) => {
            const entry = importBatch[index];
            if (entry) mapped[entry.startLine] = `Server: ${message}`;
          });
          setServerErrors(mapped);
        }
      }
    } finally {
      importLockRef.current = false;
    }
  };

  const isIndividual = markDistributionType === 'individual';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
    >
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl w-full max-w-5xl max-h-[95vh] flex flex-col shadow-2xl">
        <div className="flex items-start justify-between gap-3 p-4 sm:p-5 border-b border-[var(--border)]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
              <Upload size={18} />
            </div>
            <div className="min-w-0">
              <h3 id="bulk-import-title" className="text-base font-bold text-[var(--text)]">
                Import Questions
              </h3>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Paste several questions in the format below. Each one is checked before anything is
                saved.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isImporting}
            aria-label="Close import"
            className="p-2 rounded-xl border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-2 gap-4 p-4 sm:p-5">
          {/* Input */}
          <div className="flex flex-col gap-3 min-w-0">
            <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs" open={!text}>
              <summary className="cursor-pointer select-none px-3 py-2 font-semibold text-[var(--text)] flex items-center gap-1.5">
                <FileText size={13} className="text-[var(--primary)]" /> Format guide and example
              </summary>
              <div className="px-3 pb-3 space-y-2 text-[var(--muted)] leading-relaxed">
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>
                    Start each question with <code className="text-[var(--text)]">Q:</code>. Extra lines
                    before the options continue the question.
                  </li>
                  <li>
                    List 2 to 6 options as <code className="text-[var(--text)]">A)</code>,{' '}
                    <code className="text-[var(--text)]">B)</code>, ... in order.
                  </li>
                  <li>
                    <code className="text-[var(--text)]">Answer:</code> the letter of the correct option
                    (required).
                  </li>
                  <li>
                    <code className="text-[var(--text)]">Marks:</code>{' '}
                    {isIndividual
                      ? 'required for this quiz (each question has its own marks).'
                      : 'not needed: this quiz splits marks equally, so it is ignored.'}
                  </li>
                  <li>
                    <code className="text-[var(--text)]">Negative:</code> optional penalty for a wrong
                    answer (default 0, at most the marks).
                  </li>
                  <li>Question text up to 2000 characters, each option up to 500.</li>
                </ul>
                <pre className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[11px] text-[var(--text)] whitespace-pre-wrap break-words">
                  {BULK_FORMAT_EXAMPLE}
                </pre>
                {!text && (
                  <button
                    type="button"
                    onClick={() => handleChange(BULK_FORMAT_EXAMPLE)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--primary)]/40 text-[var(--primary)] font-semibold hover:bg-[var(--primary)]/10"
                  >
                    Paste this example
                  </button>
                )}
              </div>
            </details>

            <label htmlFor="bulk-import-text" className="text-xs font-semibold text-[var(--text)]">
              Questions to import
            </label>
            <textarea
              id="bulk-import-text"
              ref={textareaRef}
              value={text}
              onChange={(e) => handleChange(e.target.value)}
              disabled={isImporting}
              spellCheck={false}
              rows={14}
              placeholder={'Q: Your question\nA) First option\nB) Second option\nAnswer: A'}
              className="w-full flex-1 min-h-[14rem] px-3 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] font-mono text-xs leading-[1.5] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/20 disabled:opacity-60"
            />
          </div>

          {/* Preview */}
          <div className="flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold" aria-live="polite">
              <span className="text-[var(--text)]">Preview</span>
              <span className="px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400">
                {validEntries.length} valid
              </span>
              <span
                className={`px-2 py-0.5 rounded-full ${
                  invalidCount > 0
                    ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                    : 'bg-[var(--surface-2)] text-[var(--muted)]'
                }`}
              >
                {invalidCount} invalid
              </span>
            </div>

            {entries.length === 0 ? (
              <p className="text-xs text-[var(--muted)] py-8 text-center border border-dashed border-[var(--border)] rounded-xl">
                Paste questions on the left to see a preview.
              </p>
            ) : (
              <ol className="space-y-2">
                {entries.map((entry, i) => (
                  <li
                    key={`${entry.startLine}-${i}`}
                    className={`p-3 rounded-xl border text-xs ${
                      entry.isValid
                        ? 'border-[var(--border)] bg-[var(--surface-2)]/60'
                        : 'border-red-500/40 bg-red-500/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                        {entry.isValid ? (
                          <CheckCircle2 size={14} className="text-brand-500 shrink-0" />
                        ) : (
                          <AlertCircle size={14} className="text-red-500 shrink-0" />
                        )}
                        <span>
                          #{i + 1}{' '}
                          <span className="font-normal text-[var(--muted)]">
                            (line {entry.startLine}
                            {entry.endLine !== entry.startLine ? `–${entry.endLine}` : ''})
                          </span>
                        </span>
                      </div>
                      {!entry.isValid && (
                        <button
                          type="button"
                          onClick={() => focusEntry(entry)}
                          className="shrink-0 px-2 py-0.5 rounded-md border border-red-500/40 text-red-600 dark:text-red-400 font-semibold hover:bg-red-500/10"
                        >
                          Fix
                        </button>
                      )}
                    </div>
                    {entry.text && (
                      <p className="mt-1.5 text-[var(--text)] whitespace-pre-wrap break-words line-clamp-3">
                        {entry.text}
                      </p>
                    )}
                    {entry.options.length > 0 && (
                      <ul className="mt-1.5 space-y-0.5">
                        {entry.options.map((opt, idx) => (
                          <li
                            key={idx}
                            className={`break-words ${
                              entry.correctOptionIndex === idx
                                ? 'text-brand-600 dark:text-brand-400 font-semibold'
                                : 'text-[var(--muted)]'
                            }`}
                          >
                            {OPTION_LETTERS[idx]}) {opt}
                            {entry.correctOptionIndex === idx ? ' ✓' : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                    {entry.isValid && (
                      <p className="mt-1.5 text-[11px] text-[var(--muted)]">
                        {isIndividual
                          ? `${entry.payload.marks} mark${entry.payload.marks === 1 ? '' : 's'}`
                          : 'Equal marks'}
                        {entry.payload.negativeMarks > 0 ? ` • −${entry.payload.negativeMarks} if wrong` : ''}
                        {entry.marksIgnored ? ' • Marks line ignored (equal-marks quiz)' : ''}
                      </p>
                    )}
                    {entry.errors.length > 0 && (
                      <ul className="mt-1.5 space-y-0.5 text-red-600 dark:text-red-400">
                        {entry.errors.map((err, idx) => (
                          <li key={idx}>• {err}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        <div className="p-4 sm:p-5 border-t border-[var(--border)] space-y-3">
          {importError && (
            <div role="alert" className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold">
              {importError}
            </div>
          )}
          {notice && (
            <div role="status" className="p-2.5 rounded-xl bg-brand-500/10 border border-brand-500/30 text-brand-700 dark:text-brand-400 text-xs font-semibold">
              {notice}
            </div>
          )}
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <p className="text-[11px] text-[var(--muted)]">
              {invalidCount > 0 && validEntries.length > 0
                ? 'Only valid questions are imported. Invalid ones stay here for you to fix.'
                : validEntries.length > MAX_BULK_IMPORT
                  ? `Up to ${MAX_BULK_IMPORT} questions are imported at a time.`
                  : 'Nothing is saved until you click Import.'}
            </p>
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isImporting}
                className="px-4 py-2 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-2)] disabled:opacity-50"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={isImporting || importBatch.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-xs font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isImporting && <Loader2 size={14} className="animate-spin" />}
                {isImporting
                  ? 'Importing...'
                  : `Import ${importBatch.length} valid question${importBatch.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BulkImportDialog;
