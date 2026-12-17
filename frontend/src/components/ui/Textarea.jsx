import React from 'react';

/**
 * Reusable Textarea component with label, error message, and helper text.
 */
export const Textarea = React.forwardRef(({
  label = '',
  error = '',
  helperText = '',
  className = '',
  id,
  rows = 3,
  disabled = false,
  required = false,
  ...props
}, ref) => {
  const generatedId = id || (label ? `textarea-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={generatedId}
          className="block text-xs font-semibold text-[#9AA39F] uppercase tracking-wider pl-0.5"
        >
          {label} {required && <span className="text-[#DC2626]">*</span>}
        </label>
      )}

      <textarea
        ref={ref}
        id={generatedId}
        rows={rows}
        disabled={disabled}
        required={required}
        className={`w-full bg-[#18302A]/60 text-[#EFF1F0] border rounded-[12px] p-3 text-sm transition-all duration-200 outline-none placeholder-[#6E7873] resize-y focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 disabled:opacity-50 disabled:cursor-not-allowed ${
          error ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20' : 'border-[#24413A]'
        } ${className}`}
        {...props}
      />

      {error ? (
        <p className="text-xs text-[#DC2626] font-medium pl-0.5 animate-fadeIn">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[#6E7873] pl-0.5">{helperText}</p>
      ) : null}
    </div>
  );
});

Textarea.displayName = 'Textarea';
export default Textarea;
