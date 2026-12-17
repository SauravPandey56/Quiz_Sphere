import Question from '../questions/question.model.js';

// Short-lived cache of each quiz's question ids, used to validate autosave
// payloads without reading the quiz's questions on every autosave (Phase F
// §19: autosave was 7 database round trips; this removes one per autosave,
// about 16,000 queries per 500-candidate exam).
//
// Correctness rules:
//   - Any id not in the cached set triggers a fresh read before the request is
//     rejected, so a question added since the cache was filled is never
//     refused because of the cache.
//   - Question create/update/delete/duplicate/reorder/bulk import invalidate
//     the quiz's entry in this process (question.service.js).
//   - Entries expire after CACHE_TTL_MS, which bounds staleness when several
//     API processes run (another process's edits aren't seen sooner). Question
//     changes are already refused while any session of the quiz is in progress.
export const CACHE_TTL_MS = 30 * 1000;
const MAX_ENTRIES = 500;
const cache = new Map();

const loadQuestionIds = async (quizId) => {
  const docs = await Question.find({ quiz: quizId }).select('_id').lean();
  const ids = new Set(docs.map((d) => d._id.toString()));
  if (cache.size >= MAX_ENTRIES) cache.clear();
  cache.set(String(quizId), { ids, expiresAt: Date.now() + CACHE_TTL_MS });
  return ids;
};

/**
 * Returns the quiz's question-id set (strings). If any of `requiredIds` is
 * missing from a cached set, the set is re-read from the database once.
 */
export const getQuestionIdSet = async (quizId, requiredIds = []) => {
  const entry = cache.get(String(quizId));
  if (entry && entry.expiresAt > Date.now()) {
    if (requiredIds.every((id) => entry.ids.has(id))) return entry.ids;
  }
  return loadQuestionIds(quizId);
};

export const invalidateQuestionIds = (quizId) => {
  if (quizId) cache.delete(String(quizId));
};

export const clearQuestionIdCache = () => cache.clear();
