import React from 'react';

/** Brand mark: an answer bubble with a tick whose tail makes the Q. */
export const LogoMark = ({ size = 24, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <circle cx="11" cy="11" r="8.75" />
    <path d="m7.5 11.5 3 3 11 7" />
  </svg>
);

const QuizSphereLogo = ({ size = 22, className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 text-ink ${className}`}>
    <LogoMark size={size} className="shrink-0" />
    <span className="font-semibold leading-none" style={{ fontSize: Math.round(size * 0.78) }}>QuizSphere</span>
  </span>
);

export default QuizSphereLogo;
