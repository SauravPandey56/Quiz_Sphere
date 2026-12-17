import React from 'react';

/**
 * Reusable Badge component for status tags, roles, metrics, and state pills.
 * 
 * Variants:
 * - primary: Violet tint
 * - success: Emerald green tint (LIVE, Active, Completed, Correct)
 * - danger: Rose/pink tint (Closed, Rejected, Wrong, Blocked)
 * - warning: Amber tint (Paused, Upcoming, Review, Pending)
 * - gold: Gold tint (Score, Rank, Achievement)
 * - neutral: Muted surface-2 tint (Draft, Default)
 */
export const Badge = ({
  children,
  variant = 'neutral',
  size = 'md',
  dot = false,
  className = '',
  ...props
}) => {
  const baseStyles = 'inline-flex items-center font-semibold tracking-wide select-none rounded-full whitespace-nowrap transition-colors';

  const sizeStyles = {
    sm: 'text-[11px] px-2.5 py-0.5 gap-1.5',
    md: 'text-xs px-3 py-1 gap-2',
    lg: 'text-sm px-3.5 py-1.5 gap-2',
  };

  const variantStyles = {
    primary: 'bg-[#16A085]/15 text-[#34AF93] border border-[#16A085]/30',
    success: 'bg-[#16A085]/15 text-[#16A085] border border-[#16A085]/30',
    danger: 'bg-[#DC2626]/15 text-[#DC2626] border border-[#DC2626]/30',
    warning: 'bg-[#C9955E]/15 text-[#C9955E] border border-[#C9955E]/30',
    gold: 'bg-[#E5C6A0]/15 text-[#E5C6A0] border border-[#E5C6A0]/30',
    neutral: 'bg-[#18302A] text-[#9AA39F] border border-[#24413A]',
  };

  const dotColor = {
    primary: 'bg-[#16A085]',
    success: 'bg-[#16A085]',
    danger: 'bg-[#DC2626]',
    warning: 'bg-[#C9955E]',
    gold: 'bg-[#E5C6A0]',
    neutral: 'bg-[#9AA39F]',
  };

  return (
    <span
      className={`${baseStyles} ${sizeStyles[size] || sizeStyles.md} ${variantStyles[variant] || variantStyles.neutral} ${className}`}
      {...props}
    >
      {dot && (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor[variant] || 'bg-[#9AA39F]'}`} />
      )}
      {children}
    </span>
  );
};

export default Badge;
