import React, { useState, useMemo, useRef } from 'react';
import {
  Plus,
  Search,
  Trash2,
  FileQuestion,
  Loader2,
  Copy,
  GripVertical,
  ChevronUp,
  ChevronDown,
  Upload,
} from 'lucide-react';

const QuestionSidebar = ({
  questions,
  selectedQuestionId,
  isLoading,
  isSaving,
  isLocked,
  onSelectQuestion,
  onAddNew,
  onDeleteQuestion,
  onDuplicateQuestion,
  onReorder,
  onOpenBulkImport,
  isBusy = isSaving,
  isReordering = false,
  copyOrigins = {},
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const gripRefs = useRef({});

  const isFiltering = searchTerm.trim() !== '';
  // Positions are only meaningful on the full, unfiltered list.
  const canReorder = !isLocked && !isFiltering && questions.length > 1 && !!onReorder;

  const resetDrag = () => {
    setDragIndex(null);
    setOverIndex(null);
  };

  const moveQuestion = async (fromIndex, toIndex) => {
    if (!canReorder || isBusy) return;
    if (toIndex < 0 || toIndex >= questions.length || fromIndex === toIndex) return;
    const movedId = questions[fromIndex]?._id;
    const ok = await onReorder(fromIndex, toIndex);
    if (ok) {
      setAnnouncement(`Question moved to position ${toIndex + 1} of ${questions.length}.`);
    } else {
      setAnnouncement('The question order could not be saved.');
    }
    // Keep keyboard focus on the moved question's handle.
    requestAnimationFrame(() => gripRefs.current[movedId]?.focus());
  };

  const handleGripKeyDown = (e, index) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveQuestion(index, index - 1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveQuestion(index, index + 1);
    }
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
      .map((q, index) => ({ question: q, number: index + 1 }))
      .filter(({ question, number }) => {
        if (!query) return true;
        return (
          question.text?.toLowerCase().includes(query) ||
          `q${number}`.includes(query)
        );
      });
  }, [questions, searchTerm]);

  return (
    <aside
      aria-label="Quiz questions navigation"
      className="flex flex-col h-full bg-[var(--surface)] border border-[var(--border)] rounded-2xl overflow-hidden"
    >
      <div className="p-4 border-b border-[var(--border)] space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--text)]">
            Questions ({questions.length})
          </h2>
          {!isLocked && (
            <div className="flex items-center gap-1.5">
            {onOpenBulkImport && (
              <button
                type="button"
                onClick={onOpenBulkImport}
                disabled={isBusy}
                title="Import several questions at once"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--primary)] disabled:opacity-50 text-[var(--text)] text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
              >
                <Upload size={13} /> Import
              </button>
            )}
            <button
              type="button"
              onClick={onAddNew}
              disabled={isSaving}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              <Plus size={14} /> Add Question
            </button>
            </div>
          )}
        </div>

        {!isLocked && questions.length > 1 && (
          <p className="text-[11px] text-[var(--muted)] flex items-center gap-1.5 min-h-[1rem]">
            {isReordering ? (
              <>
                <Loader2 size={12} className="animate-spin text-[var(--primary)]" /> Saving order...
              </>
            ) : isFiltering ? (
              'Clear the search to reorder questions.'
            ) : (
              <>
                <GripVertical size={12} className="hidden lg:inline" />
                <span className="hidden lg:inline">Drag the handle, or focus it and use the arrow keys, to reorder.</span>
                <span className="lg:hidden">Use the arrows to reorder questions.</span>
              </>
            )}
          </p>
        )}
        <p className="sr-only" aria-live="polite">{announcement}</p>

        {questions.length > 5 && (
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search questions..."
              aria-label="Search questions"
              className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2 max-h-[65vh] lg:max-h-[calc(100vh-13rem)]">
        {isLoading && (
          <div className="flex items-center justify-center py-10 text-xs text-[var(--muted)] gap-2">
            <Loader2 size={16} className="animate-spin text-[var(--primary)]" />
            Loading questions...
          </div>
        )}

        {!isLoading && questions.length === 0 && (
          <div className="text-center py-10 px-4 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--primary)]">
              <FileQuestion size={22} />
            </div>
            <p className="text-xs font-semibold text-[var(--text)]">No questions yet</p>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              Use the editor to write your first question and add answer options.
            </p>
          </div>
        )}

        {!isLoading && questions.length > 0 && filteredQuestions.length === 0 && (
          <p className="text-center py-8 text-xs text-[var(--muted)]">
            No questions match "{searchTerm}".
          </p>
        )}

        {!isLoading &&
          filteredQuestions.map(({ question, number }) => {
            const isSelected = selectedQuestionId === question._id;
            const index = number - 1;
            const isDragging = dragIndex === index;
            const isDropTarget = overIndex === index && dragIndex !== null && dragIndex !== index;
            const isCopy = Boolean(copyOrigins[question._id]);
            return (
              <div
                key={question._id}
                data-question-row={question._id}
                onDragOver={(e) => {
                  if (dragIndex === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (overIndex !== index) setOverIndex(index);
                }}
                onDrop={(e) => handleDrop(e, index)}
                className={`group flex items-start justify-between gap-1.5 p-3 rounded-xl border transition-all ${
                  isSelected
                    ? 'bg-[var(--primary)]/10 border-[var(--primary)] shadow-sm'
                    : 'bg-[var(--surface-2)]/60 border-[var(--border)] hover:border-[var(--primary)]/40'
                } ${isDragging ? 'opacity-50' : ''} ${
                  isDropTarget
                    ? dragIndex < index
                      ? 'shadow-[0_3px_0_0_var(--primary)]'
                      : 'shadow-[0_-3px_0_0_var(--primary)]'
                    : ''
                }`}
              >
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
                    className="hidden lg:flex self-stretch items-center -ml-1.5 px-0.5 rounded-md text-[var(--muted)] hover:text-[var(--primary)] cursor-grab active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                  >
                    <GripVertical size={14} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSelectQuestion(question)}
                  className="flex-1 text-left min-w-0 focus:outline-none"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span
                      className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? 'bg-[var(--primary)] text-white'
                          : 'bg-[var(--surface)] text-[var(--primary)] border border-[var(--border)]'
                      }`}
                    >
                      Q{number}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--muted)]">
                      {question.options?.length || 0} options
                    </span>
                    {isCopy && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-brand-500/15 text-brand-600 dark:text-brand-300">
                        Copy
                      </span>
                    )}
                    {question.marks > 0 && (
                      <span className="text-[11px] font-semibold text-[var(--muted)]">
                        • {question.marks}m
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-[var(--text)] line-clamp-2 break-words">
                    {question.text}
                  </p>
                </button>

                {!isLocked && (
                  <div className="flex items-start gap-0.5 shrink-0">
                  {canReorder && (
                    <div className="flex lg:hidden flex-col">
                      <button
                        type="button"
                        onClick={() => moveQuestion(index, index - 1)}
                        disabled={isBusy || index === 0}
                        aria-label={`Move question ${number} up`}
                        className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-30 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveQuestion(index, index + 1)}
                        disabled={isBusy || index === questions.length - 1}
                        aria-label={`Move question ${number} down`}
                        className="p-1 rounded-md text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 disabled:opacity-30 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>
                  )}
                  <div className="flex flex-col items-center gap-0.5">
                  {onDuplicateQuestion && (
                    <button
                      type="button"
                      onClick={() => onDuplicateQuestion(question)}
                      disabled={isBusy}
                      aria-label={`Duplicate question ${number}`}
                      title={`Duplicate Q${number}`}
                      className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--primary)] hover:bg-[var(--primary)]/10 opacity-80 group-hover:opacity-100 transition-colors disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    >
                      <Copy size={14} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(question)}
                    disabled={isBusy}
                    aria-label={`Delete question ${number}`}
                    title={`Delete Q${number}`}
                    className="p-1.5 rounded-lg text-[var(--muted)] hover:text-red-500 hover:bg-red-500/10 opacity-80 group-hover:opacity-100 transition-colors focus:outline-none focus:ring-2 focus:ring-red-500"
                  >
                    <Trash2 size={14} />
                  </button>
                  </div>
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </aside>
  );
};

export default QuestionSidebar;
