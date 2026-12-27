import { useEffect } from 'react';

/** Names the browser tab after the current page, and restores it on leave. */
export const usePageTitle = (name) => {
  useEffect(() => {
    const previous = document.title;
    document.title = `${name} · QuizSphere`;
    return () => { document.title = previous; };
  }, [name]);
};
