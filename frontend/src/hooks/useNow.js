import { useEffect, useState } from 'react';

/** Current time in ms, refreshed every `interval` ms. For countdowns and open/closed states. */
export const useNow = (interval = 1000) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
};
