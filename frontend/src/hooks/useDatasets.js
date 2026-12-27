import { useCallback, useState } from 'react';

/**
 * Loads several API collections independently, so one failure does not blank
 * the others. A failed refresh keeps what is already on screen.
 *
 * `loaders` ({ key: async () => rows }) must be a module-level constant.
 * status[key]: 'loading' | 'ready' | 'error'
 */
export const useDatasets = (loaders, initialData) => {
  const [data, setData] = useState(initialData);
  const [status, setStatus] = useState(() => Object.fromEntries(Object.keys(loaders).map((key) => [key, 'loading'])));

  const load = useCallback((keys = Object.keys(loaders)) => Promise.all(keys.map(async (key) => {
    try {
      const result = await loaders[key]();
      setData((prev) => ({ ...prev, [key]: result }));
      setStatus((prev) => ({ ...prev, [key]: 'ready' }));
    } catch (err) {
      console.error(`Could not load ${key}`, err);
      setStatus((prev) => (prev[key] === 'ready' ? prev : { ...prev, [key]: 'error' }));
    }
  })), [loaders]);

  const retry = useCallback((key) => {
    setStatus((prev) => ({ ...prev, [key]: 'loading' }));
    load([key]);
  }, [load]);

  return { data, setData, status, load, retry };
};
