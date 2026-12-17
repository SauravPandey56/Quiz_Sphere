import React, { useEffect, useCallback } from 'react';
import ReactDOM from 'react-dom';
import { X } from 'lucide-react';

/**
 * Reusable accessible Modal dialog rendered in a React portal.
 * Respects Escape key, overlay dismissal, and scroll lock.
 */
export const Modal = ({
  isOpen = false,
  onClose,
  title = '',
  description = '',
  children,
  footer = null,
  maxWidth = 'max-w-lg',
  closeOnOverlayClick = true,
}) => {
  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape' && onClose) {
      onClose();
    }
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, handleKeyDown]);

  if (!isOpen) return null;

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#0B1714]/85 backdrop-blur-md animate-fadeIn"
      role="dialog"
      aria-modal="true"
      onClick={closeOnOverlayClick ? onClose : undefined}
    >
      <div
        className={`w-full ${maxWidth} bg-[#11211D] border border-[#24413A] rounded-[16px] shadow-[0_20px_60px_rgba(0,0,0,0.5)] overflow-hidden flex flex-col max-h-[90vh] animate-scaleUp`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-5 border-b border-[#24413A] bg-[#18302A]/40 shrink-0">
          <div>
            {title && (
              <h2 className="text-lg font-bold text-[#EFF1F0] font-heading tracking-tight">
                {title}
              </h2>
            )}
            {description && (
              <p className="text-xs text-[#9AA39F] mt-1 font-medium">
                {description}
              </p>
            )}
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="text-[#9AA39F] hover:text-[#EFF1F0] p-1.5 rounded-[8px] hover:bg-[#18302A] transition-colors -mr-2"
              aria-label="Close dialog"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto custom-scrollbar flex-1 text-[#EFF1F0]">
          {children}
        </div>

        {/* Optional Footer */}
        {footer && (
          <div className="px-6 py-4 border-t border-[#24413A] bg-[#18302A]/30 flex items-center justify-end gap-3 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};

export default Modal;
