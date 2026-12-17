import React from 'react';

/**
 * Reusable Input component with label, error message, helper text, and prefix icon.
 */
export const Input = React.forwardRef(({
  label = '',
  error = '',
  helperText = '',
  icon: Icon = null,
  rightElement = null,
  className = '',
  id,
  type = 'text',
  disabled = false,
  required = false,
  ...props
}, ref) => {
  const generatedId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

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

      <div className="relative flex items-center">
        {Icon && (
          <div className="absolute left-3.5 text-[#9AA39F] pointer-events-none flex items-center justify-center">
            <Icon size={18} />
          </div>
        )}

        <input
          ref={ref}
          id={generatedId}
          type={type}
          disabled={disabled}
          required={required}
          className={`w-full bg-[#18302A]/60 text-[#EFF1F0] border rounded-[12px] py-2.5 text-sm transition-all duration-200 outline-none placeholder-[#6E7873] focus:border-[#16A085] focus:ring-2 focus:ring-[#16A085]/20 disabled:opacity-50 disabled:cursor-not-allowed ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${rightElement ? 'pr-11' : 'pr-3.5'} ${
            error ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/20' : 'border-[#24413A]'
          } ${className}`}
          {...props}
        />

        {rightElement && (
          <div className="absolute right-3.5 flex items-center">
            {rightElement}
          </div>
        )}
      </div>

      {error ? (
        <p className="text-xs text-[#DC2626] font-medium pl-0.5 animate-fadeIn">{error}</p>
      ) : helperText ? (
        <p className="text-xs text-[#6E7873] pl-0.5">{helperText}</p>
      ) : null}
    </div>
  );
});

Input.displayName = 'Input';
export default Input;
