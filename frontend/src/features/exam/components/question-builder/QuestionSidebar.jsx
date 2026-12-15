import React, { useState, useMemo } from 'react';
import { Plus, Search, Trash2, FileQuestion, Loader2 } from 'lucide-react';

const QuestionSidebar = ({
  questions,
  selectedQuestionId,
  isLoading,
  isSaving,
  isLocked,
  onSelectQuestion,
  onAddNew,
  onDeleteQuestion,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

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
            <button
              type="button"
              onClick={onAddNew}
              disabled={isSaving}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white text-xs font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
            >
              <Plus size={14} /> Add Question
            </button>
          )}
        </div>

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
            return (
              <div
                key={question._id}
                className={`group flex items-start justify-between gap-2 p-3 rounded-xl border transition-all ${
                  isSelected
                    ? 'bg-[var(--primary)]/10 border-[var(--primary)] shadow-sm'
                    : 'bg-[var(--surface-2)]/60 border-[var(--border)] hover:border-[var(--primary)]/40'
                }`}
              >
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
                  <button
                    type="button"
                    onClick={() => onDeleteQuestion(question)}
                    disabled={isSaving}
                    aria-label={`Delete question ${number}`}
                    title={`Delete Q${number}`}
                    className="p-1.5 rounded-lg text-[var(--muted)] hover:text-rose-500 hover:bg-rose-500/10 opacity-80 group-hover:opacity-100 transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            );
          })}
      </div>
    </aside>
  );
};

export default QuestionSidebar;
