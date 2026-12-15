import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  fetchQuizQuestions,
  createQuizQuestion,
  updateQuizQuestion,
  deleteQuizQuestion,
} from '../services/examService';
import {
  MAX_OPTIONS,
  MIN_OPTIONS,
  createFormFromQuestion,
  createInitialQuestionForm,
  hasUnsavedQuestionChanges,
  syncCorrectOptionOnRemove,
  validateQuestionForm,
} from '../utils/questionValidation';

export const useQuestionBuilder = ({ quiz, onClose } = {}) => {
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

  // Cache correct answers saved during this authoring session so editing a newly
  // created/updated question preserves its selected radio option cleanly.
  const knownCorrectAnswersRef = useRef({});
  const fetchSeqRef = useRef(0);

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

  const confirmDiscardIfDirty = useCallback(() => {
    if (!isDirty) return true;
    return window.confirm(
      'You have unsaved changes to the current question. Discard these changes?'
    );
  }, [isDirty]);

  const handleSelectQuestion = useCallback(
    (question) => {
      if (isSaving || isDeleting) return;
      if (question?._id === selectedQuestionId) return;
      if (!confirmDiscardIfDirty()) return;
      loadQuestionIntoEditor(question);
    },
    [isSaving, isDeleting, selectedQuestionId, confirmDiscardIfDirty, loadQuestionIntoEditor]
  );

  const handleStartNewQuestion = useCallback(() => {
    if (isSaving || isDeleting) return;
    if (selectedQuestionId === null && !isDirty) return;
    if (!confirmDiscardIfDirty()) return;
    resetToNewQuestion();
  }, [isSaving, isDeleting, selectedQuestionId, isDirty, confirmDiscardIfDirty, resetToNewQuestion]);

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
    if (isSaving || isDeleting || !targetQuizId) return;

    const validation = validateQuestionForm(formData, quiz?.markDistributionType);
    if (!validation.isValid) {
      setFormError(validation.error);
      setSaveStatus('error');
      return;
    }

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
    if (!deleteTarget || isDeleting || isSaving || !targetQuizId) return;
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
      setIsDeleting(false);
    }
  };

  const handleRequestClose = () => {
    if (isSaving || isDeleting) return;
    if (!confirmDiscardIfDirty()) return;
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
  };
};
