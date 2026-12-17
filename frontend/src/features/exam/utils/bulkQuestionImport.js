import { MAX_OPTIONS, validateQuestionForm } from './questionValidation.js';

// Keep in sync with MAX_BULK_QUESTIONS in backend/src/modules/questions/question.service.js
export const MAX_BULK_IMPORT = 100;

export const BULK_FORMAT_EXAMPLE = `Q: Which planet is known as the Red Planet?
A) Venus
B) Mars
C) Jupiter
D) Saturn
Answer: B
Marks: 2
Negative: 0.5

Q: What is 12 x 12?
A) 124
B) 144
Answer: B
Marks: 1`;

const OPTION_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const QUESTION_RE = /^q\s*[:.)]\s*(.*)$/i;
const OPTION_RE = /^([a-z])\s*[).:]\s*(.*)$/i;
const ANSWER_RE = /^answer\s*:\s*(.*)$/i;
const MARKS_RE = /^marks\s*:\s*(.*)$/i;
const NEGATIVE_RE = /^negative(?:\s*marks)?\s*:\s*(.*)$/i;

const parseNumberField = (raw, label, errors) => {
  const value = raw.trim();
  if (value === '') {
    errors.push(`${label} is empty.`);
    return undefined;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    errors.push(`${label} must be a number (found "${value}").`);
    return undefined;
  }
  return num;
};

const buildEntry = (block, markDistributionType) => {
  const errors = [];
  const textLines = [];
  const options = [];
  let answerLetter = null;
  let marks;
  let negativeMarks;
  let sawAnswer = false;
  let sawMarks = false;
  let sawNegative = false;
  let section = 'question'; // question -> options -> fields

  block.lines.forEach(({ text: line, lineNumber }, i) => {
    if (i === 0) {
      textLines.push(line.match(QUESTION_RE)[1]);
      return;
    }

    const answerMatch = line.match(ANSWER_RE);
    const marksMatch = line.match(MARKS_RE);
    const negativeMatch = line.match(NEGATIVE_RE);
    const optionMatch = line.match(OPTION_RE);

    if (answerMatch) {
      section = 'fields';
      if (sawAnswer) errors.push(`Line ${lineNumber}: "Answer:" appears more than once.`);
      sawAnswer = true;
      answerLetter = answerMatch[1].trim();
      return;
    }
    if (marksMatch) {
      section = 'fields';
      if (sawMarks) errors.push(`Line ${lineNumber}: "Marks:" appears more than once.`);
      sawMarks = true;
      marks = parseNumberField(marksMatch[1], `Line ${lineNumber}: Marks`, errors);
      return;
    }
    if (negativeMatch) {
      section = 'fields';
      if (sawNegative) errors.push(`Line ${lineNumber}: "Negative:" appears more than once.`);
      sawNegative = true;
      negativeMarks = parseNumberField(negativeMatch[1], `Line ${lineNumber}: Negative`, errors);
      return;
    }
    if (optionMatch && section !== 'fields') {
      section = 'options';
      const letter = optionMatch[1].toUpperCase();
      const expected = OPTION_LETTERS[options.length];
      if (letter !== expected) {
        errors.push(`Line ${lineNumber}: expected option ${expected}) but found ${letter}).`);
      }
      options.push(optionMatch[2]);
      return;
    }
    if (section === 'question') {
      // Extra lines before the first option continue the question text.
      textLines.push(line);
      return;
    }
    if (section === 'options' && options.length > 0) {
      // A line without a prefix continues the previous option.
      options[options.length - 1] = `${options[options.length - 1]} ${line.trim()}`;
      return;
    }
    errors.push(`Line ${lineNumber}: not recognised ("${line.trim().slice(0, 40)}").`);
  });

  const text = textLines.join('\n').trim();

  let correctOptionIndex = null;
  if (!sawAnswer) {
    errors.push('Missing "Answer:" line (the letter of the correct option, e.g. Answer: B).');
  } else if (!/^[a-z]$/i.test(answerLetter || '')) {
    errors.push(`Answer must be a single option letter such as B (found "${answerLetter}").`);
  } else {
    const idx = OPTION_LETTERS.indexOf(answerLetter.toUpperCase());
    if (idx >= options.length) {
      errors.push(`Answer ${answerLetter.toUpperCase()} does not match any option.`);
    } else {
      correctOptionIndex = idx;
    }
  }

  const isIndividual = markDistributionType === 'individual';
  if (isIndividual && !sawMarks) {
    errors.push('Missing "Marks:" line. This quiz gives each question its own marks.');
  }

  const formData = {
    text,
    options,
    correctOptionIndex,
    marks: isIndividual ? marks : 1,
    negativeMarks: negativeMarks ?? 0,
  };

  // Structural problems first, then the same rules the editor and API use.
  let payload = null;
  if (errors.length === 0) {
    const validation = validateQuestionForm(formData, markDistributionType);
    if (validation.isValid) {
      payload = validation.payload;
    } else {
      errors.push(validation.error);
    }
  } else if (options.length > MAX_OPTIONS) {
    errors.push(`Please use no more than ${MAX_OPTIONS} answer options.`);
  }

  return {
    startLine: block.startLine,
    endLine: block.endLine,
    text,
    options,
    correctOptionIndex,
    marks: formData.marks,
    negativeMarks: formData.negativeMarks,
    marksIgnored: !isIndividual && sawMarks,
    errors,
    payload,
    isValid: errors.length === 0 && payload !== null,
  };
};

/**
 * Parses pasted questions. Each question starts with a line beginning "Q:".
 * Blank lines are ignored. Text before the first "Q:" line becomes an invalid
 * entry so it is never silently dropped.
 */
export const parseBulkQuestions = (input, markDistributionType = 'equal') => {
  const lines = typeof input === 'string' ? input.replace(/\r\n?/g, '\n').split('\n') : [];
  const blocks = [];
  let current = null;
  let stray = null;

  lines.forEach((line, i) => {
    const lineNumber = i + 1;
    if (line.trim() === '') return;
    if (QUESTION_RE.test(line.trim())) {
      current = { startLine: lineNumber, endLine: lineNumber, lines: [{ text: line.trim(), lineNumber }] };
      blocks.push(current);
      return;
    }
    if (!current) {
      if (!stray) {
        stray = { startLine: lineNumber, endLine: lineNumber };
      }
      stray.endLine = lineNumber;
      return;
    }
    current.endLine = lineNumber;
    current.lines.push({ text: line.trimEnd(), lineNumber });
  });

  const entries = blocks.map((block) => buildEntry(block, markDistributionType));
  if (stray) {
    entries.unshift({
      startLine: stray.startLine,
      endLine: stray.endLine,
      text: '',
      options: [],
      correctOptionIndex: null,
      marks: null,
      negativeMarks: null,
      marksIgnored: false,
      errors: [
        `Lines ${stray.startLine}–${stray.endLine}: text before the first "Q:" line. Start each question with "Q:".`,
      ],
      payload: null,
      isValid: false,
    });
  }

  const validCount = entries.filter((e) => e.isValid).length;
  return { entries, validCount, invalidCount: entries.length - validCount };
};

/**
 * Removes the lines belonging to the given entries from the pasted text, so
 * after a partial import only the questions still needing attention remain.
 */
export const removeEntriesFromText = (input, entriesToRemove) => {
  const lines = typeof input === 'string' ? input.replace(/\r\n?/g, '\n').split('\n') : [];
  const drop = new Set();
  entriesToRemove.forEach(({ startLine, endLine }) => {
    for (let n = startLine; n <= endLine; n += 1) drop.add(n);
  });
  return lines
    .filter((_, i) => !drop.has(i + 1))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};
