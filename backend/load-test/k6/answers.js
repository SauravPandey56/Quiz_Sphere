// Deterministic exam content and candidate behaviour, shared by the seed
// (answer key), the k6 scripts (what each candidate answers) and the
// integrity verifier (expected stored answers and scores). Plain JS: no Node
// or k6 imports, so both runtimes can load it.
export const OPTIONS_PER_QUESTION = 4;

export const optionText = (q, k) => `Q${q + 1} option ${String.fromCharCode(65 + k)}`;

// Correct option index for target question q (0-based).
export const correctIndex = (q) => (q * 7 + 1) % OPTIONS_PER_QUESTION;

// The candidate's FINAL choice for question q (candidate number c, 1-based).
// Roughly a quarter of answers are correct, the rest earn negative marks.
export const finalChoiceIndex = (c, q) => (c * 31 + q * 17) % OPTIONS_PER_QUESTION;

// Some answers are changed once before the final choice (exercises
// "last autosave wins"): the first pick differs from the final one.
export const changesAnswer = (c, q) => (c + q) % 5 === 0;
export const firstChoiceIndex = (c, q) => (finalChoiceIndex(c, q) + 1) % OPTIONS_PER_QUESTION;

// Candidates who deliberately leave a question blank.
export const skipsQuestion = (c, q) => (c * 13 + q) % 11 === 0;
