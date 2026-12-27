import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  fetchQuizQuestions,
  createQuizQuestion,
  updateQuizQuestion,
  deleteQuizQuestion,
  duplicateQuizQuestion,
  reorderQuizQuestions,
  bulkCreateQuizQuestions,
} from '../services/examService';
import { moveItem, questionIdsInOrder } from '../utils/questionOrder';
import {
  MAX_OPTIONS,
  MIN_OPTIONS,
  createFormFromQuestion,
  createInitialQuestionForm,
  hasUnsavedQuestionChanges,
  syncCorrectOptionOnRemove,
  validateQuestionForm,
} from '../utils/questionValidation';
import { UNSAVED_CHANGES_MESSAGE } from '../utils/unsavedChangesGuard';

// `confirmDiscard(message)` resolves true when unsaved edits may be dropped.
export const useQuestionBuilder = ({ quiz, onClose, confirmDiscard }) => {
  const [questions, setQuestions] = useState([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState(null); // null => creating new question
  const [formData, setFormData] = useState(createInitialQuestionForm);
  const [baselineForm, setBaselineForm] = useState(createInitialQuestionForm);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [saveStatus, setSaveStatus] = useState('idle'); // 'idle' | 'unsaved' | 'saving' | 'saved' | 'error'
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isReordering, setIsReordering] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  // Copies made in this session (copyId -> sourceId), shown with a "Copy" badge.
  const [copyOrigins, setCopyOrigins] = useState({});

  // Cache correct answers saved during this authoring session so editing a newly
  // created/updated question preserves its selected radio option cleanly.
  const knownCorrectAnswersRef = useRef({});
  const fetchSeqRef = useRef(0);
  // Synchronous in-flight lock: `isSaving`/`isDeleting` state only updates after a
  // re-render, so events dispatched in the same tick could otherwise slip through.
  const mutationInFlightRef = useRef(false);

  const targetQuizId = quiz?.quizId || quiz?._id;
  const isDirty = useMemo(
    () => hasUnsavedQuestionChanges(formData, baselineForm),
    [formData, baselineForm]
  );

  useEffect(() => {
    if (isSaving) return;
    if (isDirty) {
      setSaveStatus((prev) => (prev === 'error' ? 'error' : 'unsaved'));
    } else {
      setSaveStatus((prev) => (prev === 'unsaved' ? 'idle' : prev));
    }
  }, [isDirty, isSaving]);

  const fetchQuestions = useCallback(async () => {
    if (!targetQuizId) return [];
    const reqId = ++fetchSeqRef.current;
    setIsLoading(true);
    setLoadError('');
    try {
      const data = await fetchQuizQuestions(targetQuizId);
      if (reqId !== fetchSeqRef.current) return [];
      const list = Array.isArray(data) ? data : [];
      setQuestions(list);
      return list;
    } catch (err) {
      if (reqId !== fetchSeqRef.current) return [];
      setLoadError(
        err.response?.data?.message ||
          'We could not load the questions for this quiz. Please try refreshing.'
      );
      return [];
    } finally {
      if (reqId === fetchSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [targetQuizId]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  const resetToNewQuestion = useCallback(() => {
    const clean = createInitialQuestionForm();
    setSelectedQuestionId(null);
    setFormData(clean);
    setBaselineForm(clean);
    setFormError('');
    setSuccessMessage('');
    setSaveStatus('idle');
  }, []);

  const loadQuestionIntoEditor = useCallback((question) => {
    if (!question) return;
    const knownAnswer = knownCorrectAnswersRef.current[question._id] || null;
    const loaded = createFormFromQuestion(question, knownAnswer);
    setSelectedQuestionId(question._id);
    setFormData(loaded);
    setBaselineForm(loaded);
    setFormError('');
    setSuccessMessage('');
    setSaveStatus('idle');
  }, []);

  const confirmDiscardIfDirty = useCallback(
    async () => !isDirty || confirmDiscard(UNSAVED_CHANGES_MESSAGE),
    [isDirty, confirmDiscard]
  );

  const handleSelectQuestion = useCallback(
    async (question) => {
      if (isSaving || isDeleting || isDuplicating) return;
      if (question?._id === selectedQuestionId) return;
      if (!(await confirmDiscardIfDirty())) return;
      loadQuestionIntoEditor(question);
    },
    [isSaving, isDeleting, isDuplicating, selectedQuestionId, confirmDiscardIfDirty, loadQuestionIntoEditor]
  );

  const handleStartNewQuestion = useCallback(async () => {
    if (isSaving || isDeleting || isDuplicating) return;
    if (selectedQuestionId === null && !isDirty) return;
    if (!(await confirmDiscardIfDirty())) return;
    resetToNewQuestion();
  }, [isSaving, isDeleting, isDuplicating, selectedQuestionId, isDirty, confirmDiscardIfDirty, resetToNewQuestion]);

  const handleDiscardChanges = useCallback(() => {
    if (isSaving || isDeleting) return;
    setFormData(baselineForm);
    setFormError('');
    setSuccessMessage('');
    setSaveStatus('idle');
  }, [isSaving, isDeleting, baselineForm]);

  const handleTextChange = (value) => {
    setFormError('');
    setSuccessMessage('');
    setFormData((prev) => ({ ...prev, text: value }));
  };

  const handleOptionChange = (index, value) => {
    setFormError('');
    setSuccessMessage('');
    setFormData((prev) => {
      const nextOptions = [...prev.options];
      nextOptions[index] = value;
      const nextCorrectIndex =
        prev.correctOptionIndex === index && value.trim() === '' ? null : prev.correctOptionIndex;
      return {
        ...prev,
        options: nextOptions,
        correctOptionIndex: nextCorrectIndex,
      };
    });
  };

  const handleAddOption = () => {
    setFormError('');
    setSuccessMessage('');
    setFormData((prev) => {
      if (prev.options.length >= MAX_OPTIONS) return prev;
      return { ...prev, options: [...prev.options, ''] };
    });
  };

  const handleRemoveOption = (index) => {
    setFormError('');
    setSuccessMessage('');
    setFormData((prev) => {
      if (prev.options.length <= MIN_OPTIONS) return prev;
      const nextOptions = prev.options.filter((_, idx) => idx !== index);
      const nextCorrectIndex = syncCorrectOptionOnRemove(prev.correctOptionIndex, index);
      return {
        ...prev,
        options: nextOptions,
        correctOptionIndex: nextCorrectIndex,
      };
    });
  };

  const handleSelectCorrectOption = (index) => {
    setFormError('');
    setSuccessMessage('');
    setFormData((prev) => {
      if (!prev.options[index] || prev.options[index].trim() === '') {
        return prev;
      }
      return { ...prev, correctOptionIndex: index };
    });
  };

  const handleMarksChange = (value) => {
    setFormError('');
    setSuccessMessage('');
    setFormData((prev) => ({ ...prev, marks: value === '' ? '' : Number(value) }));
  };

  const handleNegativeMarksChange = (value) => {
    setFormError('');
    setSuccessMessage('');
    setFormData((prev) => ({ ...prev, negativeMarks: value === '' ? '' : Number(value) }));
  };

  const handleSubmit = async (e, { addAnother = false } = {}) => {
    if (e?.preventDefault) e.preventDefault();
    if (isSaving || isDeleting || mutationInFlightRef.current || !targetQuizId) return;

    const validation = validateQuestionForm(formData, quiz?.markDistributionType);
    if (!validation.isValid) {
      setFormError(validation.error);
      setSaveStatus('error');
      return;
    }

    mutationInFlightRef.current = true;
    setIsSaving(true);
    setSaveStatus('saving');
    setFormError('');
    setSuccessMessage('');

    try {
      let savedQuestion;
      if (selectedQuestionId) {
        savedQuestion = await updateQuizQuestion(
          targetQuizId,
          selectedQuestionId,
          validation.payload
        );
      } else {
        savedQuestion = await createQuizQuestion(targetQuizId, validation.payload);
      }

      if (savedQuestion?._id) {
        knownCorrectAnswersRef.current[savedQuestion._id] = validation.payload.correctAnswer;
      }

      await fetchQuestions();

      if (addAnother) {
        const clean = createInitialQuestionForm();
        setSelectedQuestionId(null);
        setFormData(clean);
        setBaselineForm(clean);
      } else if (savedQuestion?._id) {
        const nextBaseline = createFormFromQuestion(
          savedQuestion,
          validation.payload.correctAnswer
        );
        setSelectedQuestionId(savedQuestion._id);
        setFormData(nextBaseline);
        setBaselineForm(nextBaseline);
      }

      setSaveStatus('saved');
      setSuccessMessage(
        selectedQuestionId ? 'Question updated and saved.' : 'Question added to quiz.'
      );
    } catch (err) {
      setSaveStatus('error');
      setFormError(
        err.response?.data?.message ||
          "We couldn't save your question. Your changes are still here. Please try again."
      );
    } finally {
      mutationInFlightRef.current = false;
      setIsSaving(false);
    }
  };

  const requestDeleteQuestion = (question) => {
    if (isSaving || isDeleting || !question) return;
    setDeleteTarget(question);
  };

  const cancelDeleteQuestion = () => {
    if (isDeleting) return;
    setDeleteTarget(null);
  };

  const confirmDeleteQuestion = async () => {
    if (!deleteTarget || isDeleting || isSaving || mutationInFlightRef.current || !targetQuizId) {
      return;
    }
    mutationInFlightRef.current = true;
    setIsDeleting(true);
    setFormError('');
    setSuccessMessage('');

    try {
      await deleteQuizQuestion(targetQuizId, deleteTarget._id);
      const deletedId = deleteTarget._id;
      setDeleteTarget(null);
      const updatedList = await fetchQuestions();

      if (selectedQuestionId === deletedId) {
        if (updatedList.length > 0) {
          loadQuestionIntoEditor(updatedList[0]);
        } else {
          resetToNewQuestion();
        }
      }
      setSuccessMessage('Question deleted.');
    } catch (err) {
      setDeleteTarget(null);
      setFormError(
        err.response?.data?.message ||
          "We couldn't delete this question right now. Please try again."
      );
    } finally {
      mutationInFlightRef.current = false;
      setIsDeleting(false);
    }
  };

  // Phase D: duplicate a saved question directly after the original. The server
  // copies the stored (encrypted) correct answer, so unsaved editor edits and
  // stale client state can never leak into the copy.
  const handleDuplicateQuestion = async (question) => {
    if (!question?._id || !targetQuizId) return;
    if (isSaving || isDeleting || isDuplicating || isReordering || isImporting) return;
    if (mutationInFlightRef.current) return;
    // The copy opens in the editor, which would replace any unsaved edits.
    if (!(await confirmDiscardIfDirty())) return;

    mutationInFlightRef.current = true;
    setIsDuplicating(true);
    setFormError('');
    setSuccessMessage('');

    try {
      const copy = await duplicateQuizQuestion(targetQuizId, question._id);
      if (!copy?._id) throw new Error('Invalid duplicate response');

      const knownAnswer = knownCorrectAnswersRef.current[question._id];
      if (knownAnswer) {
        knownCorrectAnswersRef.current[copy._id] = knownAnswer;
      }
      setCopyOrigins((prev) => ({ ...prev, [copy._id]: question._id }));

      const list = await fetchQuestions();
      const fresh = list.find((q) => q._id === copy._id) || copy;
      loadQuestionIntoEditor(fresh);
      const position = list.findIndex((q) => q._id === copy._id);
      setSuccessMessage(
        `Copy created${position >= 0 ? ` as Q${position + 1}` : ''}. It keeps the original's saved correct answer. Edit it now and save your changes.`
      );
    } catch (err) {
      // Editor state is untouched: nothing was loaded before the request failed.
      setFormError(
        err.response?.data?.message ||
          "We couldn't duplicate this question right now. Please try again."
      );
    } finally {
      mutationInFlightRef.current = false;
      setIsDuplicating(false);
    }
  };

  // Phase D: persist a new order. The list is updated optimistically and
  // restored if the server rejects the change.
  const handleReorderQuestions = async (fromIndex, toIndex) => {
    if (!targetQuizId) return false;
    if (isSaving || isDeleting || isDuplicating || isReordering || isImporting) return false;
    if (mutationInFlightRef.current) return false;

    const previous = questions;
    const next = moveItem(previous, fromIndex, toIndex);
    if (next === previous) return false;

    mutationInFlightRef.current = true;
    setIsReordering(true);
    setQuestions(next);
    setFormError('');
    setSuccessMessage('');

    try {
      await reorderQuizQuestions(targetQuizId, questionIdsInOrder(next));
      setSuccessMessage('Question order saved.');
      return true;
    } catch (err) {
      setQuestions(previous);
      setFormError(
        err.response?.data?.message ||
          "We couldn't save the new question order. The previous order has been restored."
      );
      if (err.response?.status === 409) {
        // The list changed elsewhere; reload so the next attempt uses fresh data.
        fetchQuestions();
      }
      return false;
    } finally {
      mutationInFlightRef.current = false;
      setIsReordering(false);
    }
  };

  // Phase D: create several validated questions in one request. Returns a
  // result object instead of touching the editor, so the import dialog keeps
  // its own text on failure.
  const importQuestions = async (payloads) => {
    if (!targetQuizId || !Array.isArray(payloads) || payloads.length === 0) {
      return { ok: false, message: 'There are no valid questions to import.' };
    }
    if (isSaving || isDeleting || isDuplicating || isReordering || isImporting) {
      return { ok: false, message: 'Please wait for the current action to finish.' };
    }
    if (mutationInFlightRef.current) {
      return { ok: false, message: 'Please wait for the current action to finish.' };
    }

    mutationInFlightRef.current = true;
    setIsImporting(true);
    try {
      const result = await bulkCreateQuizQuestions(targetQuizId, payloads);
      await fetchQuestions();
      const count = result?.count ?? payloads.length;
      setFormError('');
      setSuccessMessage(`Imported ${count} question${count === 1 ? '' : 's'}.`);
      return { ok: true, count };
    } catch (err) {
      return {
        ok: false,
        message:
          err.response?.data?.message ||
          "We couldn't import these questions. Your pasted text is still here. Please try again.",
        errors: Array.isArray(err.response?.data?.errors) ? err.response.data.errors : [],
      };
    } finally {
      mutationInFlightRef.current = false;
      setIsImporting(false);
    }
  };

  const handleRequestClose = async () => {
    if (isSaving || isDeleting) return;
    if (!(await confirmDiscardIfDirty())) return;
    if (onClose) onClose();
  };

  const totalAllocatedMarks = useMemo(() => {
    if (quiz?.markDistributionType === 'individual') {
      return questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    }
    return quiz?.totalMarks || 0;
  }, [questions, quiz]);

  return {
    questions,
    selectedQuestionId,
    formData,
    isLoading,
    isSaving,
    isDeleting,
    isDirty,
    saveStatus,
    loadError,
    formError,
    successMessage,
    deleteTarget,
    isDuplicating,
    isReordering,
    isImporting,
    isBusy: isSaving || isDeleting || isDuplicating || isReordering || isImporting,
    copyOrigins,
    totalAllocatedMarks,
    fetchQuestions,
    handleTextChange,
    handleOptionChange,
    handleAddOption,
    handleRemoveOption,
    handleSelectCorrectOption,
    handleMarksChange,
    handleNegativeMarksChange,
    handleSelectQuestion,
    handleStartNewQuestion,
    handleDiscardChanges,
    handleSubmit,
    requestDeleteQuestion,
    cancelDeleteQuestion,
    confirmDeleteQuestion,
    handleRequestClose,
    handleDuplicateQuestion,
    handleReorderQuestions,
    importQuestions,
  };
};
