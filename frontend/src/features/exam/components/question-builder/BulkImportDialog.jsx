import React, { useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { Alert, Badge, Button, Dialog, Field, TextArea, cx } from '../../../../components/ui';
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

  const plural = (n) => `${n} question${n === 1 ? '' : 's'}`;

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      busy={isImporting}
      size="xl"
      title="Import questions"
      description="Paste several questions at once. Each one is checked before anything is saved."
      initialFocusRef={textareaRef}
      footer={(
        <>
          <p className="self-center text-caption text-muted sm:mr-auto">
            {invalidCount > 0 && validEntries.length > 0
              ? 'Only questions without errors are imported. The rest stay here for you to fix.'
              : validEntries.length > MAX_BULK_IMPORT
                ? `Up to ${MAX_BULK_IMPORT} questions are imported at a time.`
                : 'Nothing is saved until you choose Import.'}
          </p>
          <Button onClick={onClose} disabled={isImporting}>Close</Button>
          <Button variant="primary" onClick={handleImport} loading={isImporting} disabled={importBatch.length === 0}>
            {importBatch.length === 0 ? 'Import' : `Import ${plural(importBatch.length)}`}
          </Button>
        </>
      )}
    >
      {importError && <Alert tone="danger" className="mb-4">{importError}</Alert>}
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="min-w-0">
          <Field label="Questions to import">
            <TextArea
              ref={textareaRef}
              value={text}
              onChange={(e) => handleChange(e.target.value)}
              disabled={isImporting}
              spellCheck={false}
              rows={13}
              placeholder={'Q: Your question\nA) First option\nB) Second option\nAnswer: A'}
              className="font-mono text-base! leading-normal! sm:text-label! sm:font-normal!"
            />
          </Field>
          <details className="mt-4 rounded-control bg-surface-2 text-sm" open={!text}>
            <summary className="cursor-pointer select-none rounded-control px-4 py-3 text-label text-ink">Format guide and example</summary>
            <div className="space-y-3 px-4 pb-4 text-muted [&_code]:font-medium [&_code]:text-ink">
              <ul className="list-disc space-y-1 pl-4">
                <li>Start each question with <code>Q:</code>. Extra lines before the options continue the question.</li>
                <li>List 2 to 6 options as <code>A)</code>, <code>B)</code> and so on, in order.</li>
                <li><code>Answer:</code> the letter of the correct option (required).</li>
                <li>
                  <code>Marks:</code>{' '}
                  {isIndividual ? 'required for this quiz, because each question has its own marks.' : 'not needed. This quiz splits its marks equally, so the line is ignored.'}
                </li>
                <li><code>Negative:</code> optional penalty for a wrong answer (0 unless you set it, at most the marks).</li>
                <li>Question text can have up to 2000 characters, each option up to 500.</li>
              </ul>
              <pre className="whitespace-pre-wrap break-words rounded-card bg-surface p-3 font-mono text-caption text-ink">{BULK_FORMAT_EXAMPLE}</pre>
              {!text && <Button size="sm" onClick={() => handleChange(BULK_FORMAT_EXAMPLE)}>Use this example</Button>}
            </div>
          </details>
        </div>

        <div className="min-w-0">
          <div className="mb-1.5 flex min-h-6 flex-wrap items-center gap-4" aria-live="polite">
            <h3 className="mr-auto text-label">Check</h3>
            {validEntries.length > 0 && <Badge tone="success">{validEntries.length} ready</Badge>}
            {invalidCount > 0 && <Badge tone="danger">{invalidCount} to fix</Badge>}
          </div>

          {entries.length === 0 ? (
            <p className="border-t border-line py-4 text-sm text-muted">Your questions are listed here as you paste them</p>
          ) : (
            <ol className="divide-y divide-line border-y border-line">
              {entries.map((entry, i) => (
                <li key={`${entry.startLine}-${i}`} className="py-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex flex-wrap items-baseline gap-x-3 text-label">
                      Question {i + 1}
                      <Badge tone={entry.isValid ? 'success' : 'danger'}>{entry.isValid ? 'Ready' : 'Needs fixing'}</Badge>
                      <span className="text-caption text-muted">line {entry.startLine}{entry.endLine !== entry.startLine ? `–${entry.endLine}` : ''}</span>
                    </p>
                    {!entry.isValid && <Button size="sm" onClick={() => focusEntry(entry)}>Go to line<span className="sr-only"> {entry.startLine}</span></Button>}
                  </div>
                  {entry.text && <p className="mt-2 line-clamp-3 whitespace-pre-wrap break-words font-serif text-base">{entry.text}</p>}
                  {entry.options.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm">
                      {entry.options.map((opt, idx) => {
                        const correct = entry.correctOptionIndex === idx;
                        return (
                          <li key={idx} className={cx('break-words', correct ? 'text-success' : 'text-muted')}>
                            {OPTION_LETTERS[idx]}) {opt}{correct && <><Check size={14} className="ml-1 inline" aria-hidden="true" /><span className="sr-only"> (correct)</span></>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {entry.isValid && (
                    <p className="mt-2 text-caption text-muted">
                      {isIndividual ? `${entry.payload.marks} mark${entry.payload.marks === 1 ? '' : 's'}` : 'Equal marks'}
                      {entry.payload.negativeMarks > 0 ? `, ${entry.payload.negativeMarks} lost if wrong` : ''}
                      {entry.marksIgnored ? '. The marks line is ignored in this quiz.' : ''}
                    </p>
                  )}
                  {entry.errors.length > 0 && (
                    <ul className="mt-2 list-disc space-y-0.5 pl-4 text-sm text-danger">
                      {entry.errors.map((err, idx) => <li key={idx}>{err}</li>)}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </Dialog>
  );
};

export default BulkImportDialog;
