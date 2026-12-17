export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;
// Keep in sync with backend/src/modules/questions/question.service.js
export const MAX_QUESTION_TEXT_LENGTH = 2000;
export const MAX_OPTION_TEXT_LENGTH = 500;

export const createInitialQuestionForm = () => ({
  text: '',
  options: ['', '', '', ''],
  correctOptionIndex: null,
  marks: 1,
  negativeMarks: 0,
});

export const createFormFromQuestion = (question, knownCorrectAnswer = null) => {
  const options =
    Array.isArray(question?.options) && question.options.length >= MIN_OPTIONS
      ? [...question.options]
      : ['', '', '', ''];

  const answerText = question?.correctAnswer || knownCorrectAnswer || null;
  const matchedIndex = answerText ? options.indexOf(answerText) : -1;

  return {
    text: question?.text || '',
    options,
    correctOptionIndex: matchedIndex >= 0 ? matchedIndex : null,
    marks: question?.marks ?? 1,
    negativeMarks: question?.negativeMarks ?? 0,
  };
};

export const syncCorrectOptionOnRemove = (correctOptionIndex, removeIndex) => {
  if (correctOptionIndex === null || correctOptionIndex === undefined) return null;
  if (correctOptionIndex === removeIndex) return null;
  if (correctOptionIndex > removeIndex) return correctOptionIndex - 1;
  return correctOptionIndex;
};

export const hasUnsavedQuestionChanges = (formData, baseline = createInitialQuestionForm()) => {
  if (!formData) return false;

  const currentText = typeof formData.text === 'string' ? formData.text.trim() : '';
  const baseText = typeof baseline?.text === 'string' ? baseline.text.trim() : '';
  if (currentText !== baseText) return true;

  const currentOpts = Array.isArray(formData.options)
    ? formData.options.map((o) => (typeof o === 'string' ? o.trim() : ''))
    : [];
  const baseOpts = Array.isArray(baseline?.options)
    ? baseline.options.map((o) => (typeof o === 'string' ? o.trim() : ''))
    : [];

  if (currentOpts.length !== baseOpts.length) return true;
  if (currentOpts.some((opt, idx) => opt !== baseOpts[idx])) return true;

  if ((formData.correctOptionIndex ?? null) !== (baseline?.correctOptionIndex ?? null)) {
    return true;
  }

  if (Number(formData.marks) !== Number(baseline?.marks ?? 1)) return true;
  if (Number(formData.negativeMarks) !== Number(baseline?.negativeMarks ?? 0)) return true;

  return false;
};

export const validateQuestionForm = (formData, markDistributionType = 'equal') => {
  const text = typeof formData?.text === 'string' ? formData.text.trim() : '';
  if (!text) {
    return { isValid: false, error: 'Please enter your question before saving.' };
  }

  if (text.length > MAX_QUESTION_TEXT_LENGTH) {
    return {
      isValid: false,
      error: `Please shorten your question to ${MAX_QUESTION_TEXT_LENGTH} characters or fewer.`,
    };
  }

  if (!Array.isArray(formData?.options)) {
    return { isValid: false, error: 'Please add at least two answer options.' };
  }

  if (formData.options.length > MAX_OPTIONS) {
    return { isValid: false, error: `Please use no more than ${MAX_OPTIONS} answer options.` };
  }

  const trimmedOptions = formData.options.map((opt) => (typeof opt === 'string' ? opt.trim() : ''));

  if (trimmedOptions.some((opt) => opt.length > MAX_OPTION_TEXT_LENGTH)) {
    return {
      isValid: false,
      error: `Please keep each answer option to ${MAX_OPTION_TEXT_LENGTH} characters or fewer.`,
    };
  }

  if (trimmedOptions.some((opt) => !opt)) {
    return {
      isValid: false,
      error: 'Please fill in all answer options or remove any blank ones.',
    };
  }

  if (trimmedOptions.length < MIN_OPTIONS) {
    return { isValid: false, error: 'Please add at least two answer options.' };
  }

  if (new Set(trimmedOptions).size !== trimmedOptions.length) {
    return {
      isValid: false,
      error: 'Each answer option must be unique. Please remove duplicate text.',
    };
  }

  const idx = formData.correctOptionIndex;
  if (!Number.isInteger(idx) || idx < 0 || idx >= trimmedOptions.length || !trimmedOptions[idx]) {
    return {
      isValid: false,
      error: 'Please select one correct answer from your options.',
    };
  }

  const isIndividual = markDistributionType === 'individual';
  const parsedMarks = isIndividual ? Number(formData.marks) : 1;
  if (!Number.isFinite(parsedMarks) || parsedMarks <= 0) {
    return { isValid: false, error: 'Marks for a correct answer must be greater than 0.' };
  }

  const parsedNegativeMarks =
    formData.negativeMarks === '' || formData.negativeMarks === null || formData.negativeMarks === undefined
      ? 0
      : Number(formData.negativeMarks);
  if (!Number.isFinite(parsedNegativeMarks) || parsedNegativeMarks < 0) {
    return { isValid: false, error: 'Negative marks must be 0 or greater.' };
  }

  if (parsedNegativeMarks > parsedMarks) {
    return {
      isValid: false,
      error: 'Negative marks cannot be greater than the question marks.',
    };
  }

  return {
    isValid: true,
    error: null,
    payload: {
      text,
      options: trimmedOptions,
      correctAnswer: trimmedOptions[idx],
      marks: parsedMarks,
      negativeMarks: parsedNegativeMarks,
    },
  };
};
