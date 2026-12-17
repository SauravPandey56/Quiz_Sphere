// Pure helpers for guarding unsaved Question Builder edits against router
// navigation (browser Back/Forward and in-app links). Kept free of React so
// they can be unit-tested with node:test against a real data router.

export const UNSAVED_CHANGES_MESSAGE =
  'You have unsaved changes to the current question. Discard these changes?';

export const UNSAVED_IMPORT_MESSAGE =
  'You have pasted questions that have not been imported yet. Leave and discard them?';
export const UNSAVED_QUESTION_AND_IMPORT_MESSAGE =
  'You have unsaved changes to the current question and pasted questions that have not been imported. Discard them?';

/** Picks the confirmation text for whatever unsaved work exists. */
export const getUnsavedChangesMessage = ({ questionDirty = false, importPending = false } = {}) => {
  if (questionDirty && importPending) return UNSAVED_QUESTION_AND_IMPORT_MESSAGE;
  if (importPending) return UNSAVED_IMPORT_MESSAGE;
  return UNSAVED_CHANGES_MESSAGE;
};

/**
 * Decide whether a router navigation should be blocked.
 * @param {object} args
 * @param {boolean} args.isDirty  current form differs from the saved baseline
 * @param {boolean} args.bypass   navigation was already confirmed in-app
 * @param {{pathname:string,search?:string}} args.currentLocation
 * @param {{pathname:string,search?:string}} args.nextLocation
 */
export const shouldBlockBuilderNavigation = ({
  isDirty,
  bypass = false,
  currentLocation,
  nextLocation,
}) => {
  if (!isDirty || bypass) return false;
  if (!currentLocation || !nextLocation) return true;
  return (
    currentLocation.pathname !== nextLocation.pathname ||
    (currentLocation.search || '') !== (nextLocation.search || '')
  );
};

/**
 * Ask the user once about a blocked navigation and proceed or cancel it.
 * Returns 'proceeded', 'reset', or null when nothing was blocked.
 */
export const resolveBlockedNavigation = (blocker, confirmFn, message = UNSAVED_CHANGES_MESSAGE) => {
  if (!blocker || blocker.state !== 'blocked') return null;
  if (confirmFn(message)) {
    blocker.proceed();
    return 'proceeded';
  }
  blocker.reset();
  return 'reset';
};
