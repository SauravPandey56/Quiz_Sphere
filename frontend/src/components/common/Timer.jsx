import React, { useState, useEffect, useRef } from 'react';
import { Timer as TimerIcon } from 'lucide-react';

const Timer = ({ duration = 0, onTimeUp, size = 18, className = "" }) => {
  const [timeLeft, setTimeLeft] = useState(duration > 0 ? duration : 0);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;

  useEffect(() => {
    // Sync external duration changes without resetting on every 1s parent clock update
    setTimeLeft(prev => {
      if (duration <= 0) return 0;
      if (Math.abs(prev - duration) > 1) {
        return duration;
      }
      return prev > 0 ? prev : duration;
    });
  }, [duration]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          if (prev === 1 && onTimeUpRef.current) {
            onTimeUpRef.current();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalId);
  }, []);

  // Fallback if no valid duration
  if (duration === undefined || duration === null) {
     return null; 
  }

  const formatTime = (secs) => {
    if (secs <= 0) return '00:00:00';
    const h = Math.floor(secs / 3600).toString().padStart(2, '0');
    const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return h === '00' ? `${m}:${s}` : `${h}:${m}:${s}`;
  };

  return (
    <div className={`flex items-center font-black ${className}`}>
      <TimerIcon size={size} className="mr-2 shrink-0 animate-pulse" />
      <span>{formatTime(timeLeft)}</span>
    </div>
  );
};

export default Timer;
