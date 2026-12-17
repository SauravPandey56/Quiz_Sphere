/**
 * Returns a new array with the item at `fromIndex` moved to `toIndex`.
 * Returns the original array when the move is a no-op or out of range, so
 * callers can skip the API request.
 */
export const moveItem = (list, fromIndex, toIndex) => {
  if (!Array.isArray(list)) return list;
  const len = list.length;
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= len ||
    toIndex >= len ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
};

export const questionIdsInOrder = (questions) =>
  Array.isArray(questions) ? questions.map((q) => q._id) : [];
