import React, { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, GripVertical, Trash2 } from 'lucide-react';
import { Badge, Button, EmptyState, IconButton, SearchInput, Skeleton, cx } from '../../../../components/ui';

/**
 * Question list: select, search, reorder (drag handle with arrow keys on
 * desktop, up/down buttons on touch), duplicate, delete and import.
 */
const QuestionSidebar = ({
  questions, selectedQuestionId, isLoading, isSaving, isLocked, onSelectQuestion, onAddNew, onDeleteQuestion, onDuplicateQuestion,
  onReorder, onOpenBulkImport, isBusy = isSaving, isReordering = false, copyOrigins = {}, showMarks = false,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const gripRefs = useRef({});

  const isFiltering = searchTerm.trim() !== '';
  // Positions are only meaningful on the full, unfiltered list.
  const canReorder = !isLocked && !isFiltering && questions.length > 1;

  const resetDrag = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  const moveQuestion = async (fromIndex, toIndex) => {
    if (!canReorder || isBusy) return;
    if (toIndex < 0 || toIndex >= questions.length || fromIndex === toIndex) return;
    const movedId = questions[fromIndex]?._id;
    const ok = await onReorder(fromIndex, toIndex);
    setAnnouncement(ok ? `Question moved to position ${toIndex + 1} of ${questions.length}.` : 'The question order could not be saved.');
    // Keep keyboard focus on the moved question's handle.
    requestAnimationFrame(() => gripRefs.current[movedId]?.focus());
  };

  const handleGripKeyDown = (e, index) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    moveQuestion(index, e.key === 'ArrowUp' ? index - 1 : index + 1);
  };

  const handleDrop = (e, index) => {
    e.preventDefault();
    const from = dragIndex;
    resetDrag();
    // Persist once, on a valid drop only (no requests while dragging).
    if (from !== null && from !== index) moveQuestion(from, index);
  };

  const filteredQuestions = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return questions
      .map((question, index) => ({ question, number: index + 1 }))
      .filter(({ question, number }) => !query || question.text?.toLowerCase().includes(query) || `q${number}`.includes(query));
  }, [questions, searchTerm]);

  return (
    <div>
      {!isLocked && (
        <div className="flex gap-2 pb-3">
          <Button onClick={onAddNew} disabled={isSaving} className="flex-1">Add question</Button>
          <Button onClick={onOpenBulkImport} disabled={isBusy} title="Import several questions at once">Import</Button>
        </div>
      )}
      {questions.length > 5 && <SearchInput value={searchTerm} onChange={setSearchTerm} placeholder="Search questions" label="Search questions" className="mb-3" />}
      {!isLocked && questions.length > 1 && (
        <p className="mb-2 text-caption text-muted">
          {isReordering ? 'Saving the new order…' : isFiltering ? 'Clear the search to reorder.' : (
            <><span className="max-lg:hidden">Drag a handle, or use its arrow keys, to reorder.</span><span className="lg:hidden">Use the arrows to reorder.</span></>
          )}
        </p>
      )}
      <p className="sr-only" aria-live="polite">{announcement}</p>

      {isLoading && <div className="space-y-2" role="status" aria-label="Loading questions">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-16" />)}</div>}
      {!isLoading && questions.length === 0 && <EmptyState compact title="No questions yet" description="Write the first one in the editor, or import several at once." />}
      {!isLoading && questions.length > 0 && filteredQuestions.length === 0 && <p className="py-6 text-sm text-muted">No questions match “{searchTerm}”</p>}

      {!isLoading && filteredQuestions.length > 0 && (
        <ol className="divide-y divide-line border-y border-line" aria-label="Questions">
          {filteredQuestions.map(({ question, number }) => {
            const isSelected = selectedQuestionId === question._id;
            const index = number - 1;
            const isDropTarget = overIndex === index && dragIndex !== null && dragIndex !== index;
            return (
              <li
                key={question._id}
                data-question-row={question._id}
                onDragOver={(e) => {
                  if (dragIndex === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (overIndex !== index) setOverIndex(index);
                }}
                onDrop={(e) => handleDrop(e, index)}
                className={cx(
                  'group transition-[background-color,box-shadow,opacity] duration-150',
                  isSelected ? 'bg-marker-soft' : 'hover:bg-surface-3',
                  dragIndex === index && 'opacity-50',
                  isDropTarget && (dragIndex < index ? 'shadow-[0_3px_0_0_var(--qs-ink)]' : 'shadow-[0_-3px_0_0_var(--qs-ink)]'),
                )}
              >
                <div className="flex items-stretch">
                  {canReorder && (
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) gripRefs.current[question._id] = el;
                        else delete gripRefs.current[question._id];
                      }}
                      draggable={!isBusy}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', question._id);
                        const row = e.currentTarget.closest('[data-question-row]');
                        if (row) e.dataTransfer.setDragImage(row, 16, 16);
                        setDragIndex(index);
                      }}
                      onDragEnd={resetDrag}
                      onKeyDown={(e) => handleGripKeyDown(e, index)}
                      disabled={isBusy}
                      aria-label={`Reorder question ${number}. Use the up and down arrow keys to move it.`}
                      title="Drag to reorder"
                      className="flex w-7 shrink-0 cursor-grab items-center justify-center rounded-control text-faint hover:text-ink active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40 max-lg:hidden"
                    >
                      <GripVertical size={16} aria-hidden="true" />
                    </button>
                  )}
                  <button type="button" onClick={() => onSelectQuestion(question)} aria-current={isSelected ? 'true' : undefined} className={cx('flex min-w-0 flex-1 gap-2.5 rounded-control py-3 pr-1 text-left', canReorder ? 'pl-3 lg:pl-1' : 'pl-3')}>
                    <span className={cx('w-5 shrink-0 text-right font-serif text-lg leading-5', isSelected ? 'text-ink' : 'text-muted')}>{number}</span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 break-words text-sm">{question.text}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted">
                        {question.options?.length || 0} answers{showMarks && question.marks > 0 && `, ${question.marks} ${question.marks === 1 ? 'mark' : 'marks'}`}
                        {copyOrigins[question._id] && <Badge tone="accent">Copy</Badge>}
                      </span>
                    </span>
                  </button>
                  {!isLocked && (
                    // Always takes its space, so rows never jump on hover.
                    <div className={cx('grid shrink-0 grid-cols-2 content-center transition-opacity duration-150 lg:grid-cols-1', !isSelected && 'lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100')}>
                      {canReorder && <IconButton size="sm" icon={ArrowUp} label={`Move question ${number} up`} onClick={() => moveQuestion(index, index - 1)} disabled={isBusy || index === 0} className="lg:hidden" />}
                      <IconButton size="sm" icon={Copy} label={`Duplicate question ${number}`} onClick={() => onDuplicateQuestion(question)} disabled={isBusy} />
                      {canReorder && <IconButton size="sm" icon={ArrowDown} label={`Move question ${number} down`} onClick={() => moveQuestion(index, index + 1)} disabled={isBusy || index === questions.length - 1} className="lg:hidden" />}
                      <IconButton size="sm" icon={Trash2} tone="danger" label={`Delete question ${number}`} onClick={() => onDeleteQuestion(question)} disabled={isBusy} />
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};

export default QuestionSidebar;
