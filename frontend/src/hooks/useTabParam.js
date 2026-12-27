import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * The active dashboard section, kept in the URL (?tab=…) so the Back button,
 * reloads and shared links all work. The first id is the default and leaves
 * the URL clean; unknown values fall back to it.
 */
export const useTabParam = (ids) => {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const activeTab = ids.includes(requested) ? requested : ids[0];
  const setActiveTab = useCallback((id) => setParams(id === ids[0] ? {} : { tab: id }), [ids, setParams]);
  return [activeTab, setActiveTab];
};
