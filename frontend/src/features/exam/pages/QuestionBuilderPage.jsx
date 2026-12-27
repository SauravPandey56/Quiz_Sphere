import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import { useParams, useLocation, useNavigate, useBlocker } from 'react-router-dom';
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
import { Alert, Button, Dialog, EmptyState, Notices, PageLoader, cx } from '../../../components/ui';
import { useMediaQuery } from '../../../hooks/useMediaQuery';
import { useNotices } from '../../../hooks/useNotices';
import { usePageTitle } from '../../../hooks/usePageTitle';
import {
  shouldBlockBuilderNavigation,
  resolveBlockedNavigation,
  getUnsavedChangesMessage,
} from '../utils/unsavedChangesGuard';

const DISCARD_CONFIRM = { title: 'Discard your changes?', confirmLabel: 'Discard', cancelLabel: 'Keep editing', tone: 'danger' };

const BuilderUnavailable = ({ message, onBack }) => (
  <main className="flex min-h-dvh items-center justify-center p-5">
    <div className="w-full max-w-md">
      <EmptyState title="The question builder could not open" description={message} action={<Button variant="primary" onClick={onBack}>Back to dashboard</Button>} />
    </div>
  </main>
);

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
  const [listOpen, setListOpen] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const notices = useNotices();
  const { notify, requestConfirm } = notices;
  const confirmDiscard = useCallback((message) => requestConfirm({ ...DISCARD_CONFIRM, message }), [requestConfirm]);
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
    confirmDiscard,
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
    confirmDiscard(unsavedMessage).then((leave) => resolveBlockedNavigation(blocker, () => leave));
  }, [blocker, unsavedMessage, confirmDiscard]);

  usePageTitle(quiz?.title || 'Question builder');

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
  const handleBack = async () => {
    if (builder.isBusy) return;
    if (importPending && !builder.isDirty) {
      if (!(await confirmDiscard(getUnsavedChangesMessage({ importPending: true })))) return;
      setBulkImportText('');
      allowNavigationRef.current = true;
      navigate('/');
      return;
    }
    if (importPending && builder.isDirty) {
      if (!(await confirmDiscard(unsavedMessage))) return;
      allowNavigationRef.current = true;
      navigate('/');
      return;
    }
    builder.handleRequestClose();
  };

  // Close the small-screen list after choosing something in it.
  const fromList = (action) => (question) => {
    setListOpen(false);
    action(question);
  };
  const questionList = (
    <QuestionSidebar
      questions={builder.questions}
      showMarks={quiz?.markDistributionType === 'individual'}
      selectedQuestionId={builder.selectedQuestionId}
      isLoading={builder.isLoading}
      isSaving={builder.isSaving}
      isBusy={builder.isBusy}
      isReordering={builder.isReordering}
      isLocked={isLocked}
      copyOrigins={builder.copyOrigins}
      onSelectQuestion={fromList(builder.handleSelectQuestion)}
      onAddNew={fromList(builder.handleStartNewQuestion)}
      onDuplicateQuestion={fromList(builder.handleDuplicateQuestion)}
      onOpenBulkImport={fromList(() => setBulkImportOpen(true))}
      onDeleteQuestion={builder.requestDeleteQuestion}
      onReorder={builder.handleReorderQuestions}
    />
  );

  const handleSubmitForReview = async () => {
    if (!quiz || builder.questions.length === 0 || isSubmittingReview) return;
    if (builder.isDirty) {
      notify('error', 'You have unsaved changes', 'Save or discard the current question before you submit the quiz.');
      return;
    }
    const ok = await requestConfirm({
      title: 'Submit for review?',
      message: 'An administrator checks the quiz and approves it. Until then you can view the questions but not change them.',
      confirmLabel: 'Submit for review',
    });
    if (!ok) return;

    setIsSubmittingReview(true);
    try {
      const updated = await submitQuizForReview(quiz.deploymentId || quiz._id);
      setQuiz(updated);
      notify('success', 'Submitted for review', quiz.title);
    } catch (err) {
      notify('error', 'Could not submit the quiz', err.response?.data?.message || 'Check your connection and try again.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  if (!canAuthor) return <BuilderUnavailable message="Only examiners and administrators can edit quiz questions." onBack={() => navigate('/')} />;
  if (quizLoading) return <PageLoader label="Opening the question builder" />;
  if (quizError || !quiz) return <BuilderUnavailable message={quizError || 'Quiz not found.'} onBack={() => navigate('/')} />;

  return (
    <div className="flex min-h-dvh w-full flex-col">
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

      <main className="mx-auto w-full max-w-[1520px] flex-1 px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pt-8">
        {builder.loadError && (
          <Alert tone="danger" className="mb-5" action={<Button size="sm" onClick={builder.fetchQuestions}>Try again</Button>}>{builder.loadError}</Alert>
        )}
        {!isDesktop && <Button onClick={() => setListOpen(true)} className="mb-4 w-full sm:w-auto">All questions ({builder.questions.length})</Button>}

        <div className={cx('grid grid-cols-1 items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]', showPreview && 'xl:grid-cols-[300px_minmax(0,1fr)_380px]')}>
          {isDesktop && (
            <aside aria-label="Questions" className="sticky top-24 -mx-2 max-h-[calc(100dvh-7rem)] overflow-y-auto scroll-thin px-2 py-1 xl:row-span-2">
              {questionList}
            </aside>
          )}
          <div className="mx-auto w-full min-w-0 max-w-[820px]">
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
                const current = builder.questions.find((q) => q._id === builder.selectedQuestionId);
                if (current) builder.requestDeleteQuestion(current);
              }}
            />
          </div>
          {showPreview && (
            <div className="mx-auto w-full min-w-0 max-w-[820px] lg:col-start-2 xl:sticky xl:top-24 xl:col-start-3">
              <QuestionPreview
                key={builder.selectedQuestionId || 'new'}
                formData={builder.formData}
                questionNumber={selectedQuestionNumber}
                markDistributionType={quiz.markDistributionType}
                quizTotalMarks={quiz.totalMarks}
                totalQuestions={builder.selectedQuestionId ? builder.questions.length : builder.questions.length + 1}
              />
            </div>
          )}
        </div>
      </main>

      <Dialog open={listOpen && !isDesktop} onClose={() => setListOpen(false)} title="Questions" size="md">{questionList}</Dialog>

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

      <Notices notices={notices} />
    </div>
  );
};

export default QuestionBuilderPage;
