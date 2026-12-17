import React from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Reusable Button component aligned with the Dark Premium SaaS design system.
 * 
 * Variants:
 * - primary: Violet gradient with subtle hover elevation and soft glow.
 * - secondary: Elevated surface-2 with border.
 * - outline: Subtle surface border, hover fill.
 * - ghost: Transparent background, hover surface.
 * - danger: Muted red surface with red border.
 * - gold: Amber/gold gradient for primary completion / achievement actions.
 */
export const Button = React.forwardRef(({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  icon: Icon = null,
  iconPosition = 'left',
  className = '',
  type = 'button',
  ...props
}, ref) => {
  const baseStyles = 'inline-flex items-center justify-center font-semibold transition-all duration-200 select-none outline-none focus-visible:ring-2 focus-visible:ring-[#16A085] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1714] disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.98]';

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 rounded-[10px] gap-1.5',
    md: 'text-sm px-4 py-2.5 rounded-[12px] gap-2',
    lg: 'text-base px-6 py-3.5 rounded-[14px] gap-2.5',
  };

  const variantStyles = {
    primary: 'bg-[#0F7A65] text-white hover:bg-[#0C6251] shadow-[0_4px_16px_rgba(22,160,133,0.25)] hover:shadow-[0_6px_20px_rgba(22,160,133,0.35)] hover:-translate-y-0.5',
    secondary: 'bg-[#18302A] text-[#EFF1F0] border border-[#24413A] hover:bg-[#1F3B34] hover:border-[#2F5248]',
    outline: 'bg-transparent text-[#EFF1F0] border border-[#24413A] hover:bg-[#11211D] hover:border-[#2F5248]',
    ghost: 'bg-transparent text-[#9AA39F] hover:text-[#EFF1F0] hover:bg-[#18302A]/60',
    danger: 'bg-[#DC2626]/10 text-[#DC2626] border border-[#DC2626]/20 hover:bg-[#DC2626]/20 hover:border-[#DC2626]/40',
    gold: 'bg-gradient-to-r from-[#E5C6A0] to-[#C9955E] text-[#0B1714] font-bold hover:brightness-105 shadow-[0_4px_16px_rgba(229,198,160,0.25)] hover:-translate-y-0.5',
  };

  const iconSizes = {
    sm: 14,
    md: 16,
    lg: 18,
  };

  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || isLoading}
      className={`${baseStyles} ${sizeStyles[size] || sizeStyles.md} ${variantStyles[variant] || variantStyles.primary} ${className}`}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 size={iconSizes[size] || 16} className="animate-spin shrink-0" />
          <span>{children}</span>
        </>
      ) : (
        <>
          {Icon && iconPosition === 'left' && <Icon size={iconSizes[size] || 16} className="shrink-0" />}
          <span>{children}</span>
          {Icon && iconPosition === 'right' && <Icon size={iconSizes[size] || 16} className="shrink-0" />}
        </>
      )}
    </button>
  );
});

Button.displayName = 'Button';
export default Button;
