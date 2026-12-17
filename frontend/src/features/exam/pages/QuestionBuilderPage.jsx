import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { useParams, useLocation, useNavigate, useBlocker } from 'react-router-dom';
import { List, X, Loader2, AlertCircle } from 'lucide-react';
import { AuthContext } from '../../auth/context/AuthContext';
import { fetchQuizStatus } from '../services/examService';
import { submitQuizForReview } from '../../examiner/services/examinerService';
import { useQuestionBuilder } from '../hooks/useQuestionBuilder';
import QuestionBuilderHeader from '../components/question-builder/QuestionBuilderHeader';
import QuestionSidebar from '../components/question-builder/QuestionSidebar';
import QuestionEditor from '../components/question-builder/QuestionEditor';
import QuestionPreview from '../components/question-builder/QuestionPreview';
import DeleteQuestionDialog from '../components/question-builder/DeleteQuestionDialog';
import BulkImportDialog from '../components/question-builder/BulkImportDialog';
import {
  shouldBlockBuilderNavigation,
  resolveBlockedNavigation,
  getUnsavedChangesMessage,
} from '../utils/unsavedChangesGuard';

const QuestionBuilderPage = () => {
  const { quizId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  // Only quiz authors may open the builder; the backend enforces this too.
  const canAuthor = user?.role === 'examiner' || user?.role === 'admin';

  const [quiz, setQuiz] = useState(location.state?.quiz || null);
  const [quizLoading, setQuizLoading] = useState(!location.state?.quiz);
  const [quizError, setQuizError] = useState('');
  const [showPreview, setShowPreview] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  // Bulk import text lives here (not in the dialog) so closing and reopening
  // the dialog keeps it, and the leave-page guards can see it.
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [bulkImportText, setBulkImportText] = useState('');
  const importPending = bulkImportText.trim() !== '';

  useEffect(() => {
    let cancelled = false;
    const loadQuiz = async () => {
      if (!quizId || !canAuthor) return;
      if (!location.state?.quiz) {
        setQuizLoading(true);
      }
      setQuizError('');
      try {
        const data = await fetchQuizStatus(quizId);
        if (!cancelled && data) {
          setQuiz(data);
        }
      } catch (err) {
        if (!cancelled && !location.state?.quiz) {
          setQuizError(
            err.response?.data?.message || 'Unable to load quiz details for Question Builder.'
          );
        }
      } finally {
        if (!cancelled) {
          setQuizLoading(false);
        }
      }
    };
    loadQuiz();
    return () => {
      cancelled = true;
    };
  }, [quizId, location.state, canAuthor]);

  // Set when the user has already confirmed leaving through an in-app control,
  // so the router blocker below doesn't ask a second time.
  const allowNavigationRef = useRef(false);

  const builder = useQuestionBuilder({
    quiz: canAuthor ? quiz : null,
    onClose: () => {
      allowNavigationRef.current = true;
      navigate('/');
    },
  });

  // Guard unsaved edits (and pasted-but-not-imported questions) against router
  // navigation, including browser Back/Forward.
  const isDirty = builder.isDirty || importPending;
  const unsavedMessage = getUnsavedChangesMessage({
    questionDirty: builder.isDirty,
    importPending,
  });
  const blockerFn = useCallback(
    ({ currentLocation, nextLocation }) =>
      shouldBlockBuilderNavigation({
        isDirty,
        bypass: allowNavigationRef.current,
        currentLocation,
        nextLocation,
      }),
    [isDirty]
  );
  const blocker = useBlocker(blockerFn);
  const handledBlockKeyRef = useRef(null);

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      handledBlockKeyRef.current = null;
      return;
    }
    // Ask once per blocked navigation, even if the effect re-runs.
    const key = blocker.location?.key ?? 'blocked';
    if (handledBlockKeyRef.current === key) return;
    handledBlockKeyRef.current = key;
    resolveBlockedNavigation(blocker, (message) => window.confirm(message), unsavedMessage);
  }, [blocker, unsavedMessage]);

  // Protect unsaved changes against browser refresh or tab close
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const isLocked =
    user?.role === 'examiner' &&
    quiz?.status !== 'DRAFT' &&
    quiz?.updatePermissionStatus !== 'granted';

  const canSubmitForReview = user?.role === 'examiner' && quiz?.status === 'DRAFT';

  const selectedIndex = builder.questions.findIndex(
    (q) => q._id === builder.selectedQuestionId
  );
  const selectedQuestionNumber =
    selectedIndex >= 0 ? selectedIndex + 1 : builder.questions.length + 1;

  // In-app "Back to Dashboard": the builder hook asks about question edits;
  // pasted import text is asked about here first. One question per kind of work.
  const handleBack = () => {
    if (builder.isBusy) return;
    if (importPending && !builder.isDirty) {
      if (!window.confirm(getUnsavedChangesMessage({ importPending: true }))) return;
      setBulkImportText('');
      allowNavigationRef.current = true;
      navigate('/');
      return;
    }
    if (importPending && builder.isDirty) {
      if (!window.confirm(unsavedMessage)) return;
      allowNavigationRef.current = true;
      navigate('/');
      return;
    }
    builder.handleRequestClose();
  };

  const sidebarActionProps = {
    isBusy: builder.isBusy,
    isReordering: builder.isReordering,
    copyOrigins: builder.copyOrigins,
    onDuplicateQuestion: builder.handleDuplicateQuestion,
    onReorder: builder.handleReorderQuestions,
    onOpenBulkImport: () => setBulkImportOpen(true),
  };

  const handleSubmitForReview = async () => {
    if (!quiz || builder.questions.length === 0 || isSubmittingReview) return;
    if (builder.isDirty) {
      alert('Please save or discard your current question changes before submitting for review.');
      return;
    }
    if (!window.confirm('Submit this quiz for administrator approval?')) return;

    setIsSubmittingReview(true);
    try {
      const updated = await submitQuizForReview(quiz.deploymentId || quiz._id);
      setQuiz(updated);
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to submit quiz for review.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  if (!canAuthor) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg)] text-[var(--text)] p-6">
        <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 text-center space-y-4">
          <AlertCircle size={32} className="mx-auto text-red-500" />
          <h1 className="text-lg font-bold">Could Not Open Question Builder</h1>
          <p className="text-xs text-[var(--muted)]">
            Only examiners and administrators can edit quiz questions.
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (quizLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg)] text-[var(--text)]">
        <div className="flex items-center gap-3 text-sm font-semibold text-[var(--primary)]">
          <Loader2 size={20} className="animate-spin" />
          Loading Question Builder...
        </div>
      </div>
    );
  }

  if (quizError || !quiz) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[var(--bg)] text-[var(--text)] p-6">
        <div className="max-w-md w-full bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 text-center space-y-4">
          <AlertCircle size={32} className="mx-auto text-red-500" />
          <h1 className="text-lg font-bold">Could Not Open Question Builder</h1>
          <p className="text-xs text-[var(--muted)]">{quizError || 'Quiz not found.'}</p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-xs font-bold"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <QuestionBuilderHeader
        quiz={quiz}
        questionCount={builder.questions.length}
        totalAllocatedMarks={builder.totalAllocatedMarks}
        saveStatus={builder.saveStatus}
        isLocked={isLocked}
        showPreview={showPreview}
        onTogglePreview={() => setShowPreview((prev) => !prev)}
        onBack={handleBack}
        canSubmitForReview={canSubmitForReview}
        isSubmittingReview={isSubmittingReview}
        onSubmitForReview={handleSubmitForReview}
      />

      {/* Mobile Question Navigation Trigger */}
      <div className="lg:hidden px-4 pt-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileSidebarOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--text)]"
        >
          <List size={15} className="text-[var(--primary)]" />
          Questions ({builder.questions.length})
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Question navigation drawer"
          className="fixed inset-0 z-50 lg:hidden bg-black/50 backdrop-blur-sm flex"
        >
          <div className="w-80 max-w-[85vw] h-full bg-[var(--bg)] p-3 flex flex-col">
            <div className="flex justify-end pb-2">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                aria-label="Close question list"
                className="p-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--text)]"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <QuestionSidebar
                questions={builder.questions}
                selectedQuestionId={builder.selectedQuestionId}
                isLoading={builder.isLoading}
                isSaving={builder.isSaving}
                isLocked={isLocked}
                onSelectQuestion={(q) => {
                  builder.handleSelectQuestion(q);
                  setMobileSidebarOpen(false);
                }}
                onAddNew={() => {
                  builder.handleStartNewQuestion();
                  setMobileSidebarOpen(false);
                }}
                onDeleteQuestion={builder.requestDeleteQuestion}
                {...sidebarActionProps}
                onDuplicateQuestion={(q) => {
                  builder.handleDuplicateQuestion(q);
                  setMobileSidebarOpen(false);
                }}
                onOpenBulkImport={() => {
                  setMobileSidebarOpen(false);
                  setBulkImportOpen(true);
                }}
              />
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileSidebarOpen(false)} />
        </div>
      )}

      {/* Main 3-Zone Workspace */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto p-4 sm:p-6">
        {builder.loadError && (
          <div
            role="alert"
            className="mb-4 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center justify-between gap-3"
          >
            <span>{builder.loadError}</span>
            <button
              type="button"
              onClick={builder.fetchQuestions}
              className="underline font-bold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        <div
          className={`grid grid-cols-1 gap-6 items-start ${
            showPreview
              ? 'lg:grid-cols-[280px_minmax(0,1fr)_340px]'
              : 'lg:grid-cols-[280px_minmax(0,1fr)]'
          }`}
        >
          {/* Desktop Left Sidebar */}
          <div className="hidden lg:block sticky top-24">
            <QuestionSidebar
              questions={builder.questions}
              selectedQuestionId={builder.selectedQuestionId}
              isLoading={builder.isLoading}
              isSaving={builder.isSaving}
              isLocked={isLocked}
              onSelectQuestion={builder.handleSelectQuestion}
              onAddNew={builder.handleStartNewQuestion}
              onDeleteQuestion={builder.requestDeleteQuestion}
              {...sidebarActionProps}
            />
          </div>

          {/* Center Editor */}
          <QuestionEditor
            quiz={quiz}
            selectedQuestionId={builder.selectedQuestionId}
            selectedQuestionNumber={selectedQuestionNumber}
            formData={builder.formData}
            isSaving={builder.isSaving}
            isBusy={builder.isBusy}
            isDirty={builder.isDirty}
            isLocked={isLocked}
            formError={builder.formError}
            successMessage={builder.successMessage}
            onTextChange={builder.handleTextChange}
            onOptionChange={builder.handleOptionChange}
            onAddOption={builder.handleAddOption}
            onRemoveOption={builder.handleRemoveOption}
            onSelectCorrectOption={builder.handleSelectCorrectOption}
            onMarksChange={builder.handleMarksChange}
            onNegativeMarksChange={builder.handleNegativeMarksChange}
            onSubmit={builder.handleSubmit}
            onDiscard={builder.handleDiscardChanges}
            onDeleteSelected={() => {
              const current = builder.questions.find(
                (q) => q._id === builder.selectedQuestionId
              );
              if (current) builder.requestDeleteQuestion(current);
            }}
          />

          {/* Right Live Preview */}
          {showPreview && (
            <div className="lg:sticky lg:top-24">
              <QuestionPreview
                formData={builder.formData}
                questionNumber={selectedQuestionNumber}
                markDistributionType={quiz.markDistributionType}
                quizTotalMarks={quiz.totalMarks}
                totalQuestions={
                  builder.selectedQuestionId
                    ? builder.questions.length
                    : builder.questions.length + 1
                }
              />
            </div>
          )}
        </div>
      </main>

      <BulkImportDialog
        isOpen={bulkImportOpen && !isLocked}
        text={bulkImportText}
        onTextChange={setBulkImportText}
        markDistributionType={quiz.markDistributionType}
        isImporting={builder.isImporting}
        onImport={builder.importQuestions}
        onClose={() => setBulkImportOpen(false)}
      />

      <DeleteQuestionDialog
        question={builder.deleteTarget}
        isDeleting={builder.isDeleting}
        onCancel={builder.cancelDeleteQuestion}
        onConfirm={builder.confirmDeleteQuestion}
      />
    </div>
  );
};

export default QuestionBuilderPage;
