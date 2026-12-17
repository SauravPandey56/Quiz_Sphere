import React from 'react';
import { HelpCircle } from 'lucide-react';

/**
 * Reusable EmptyState component with icon, heading, description, and optional action.
 */
export const EmptyState = ({
  icon: Icon = HelpCircle,
  title = 'No items found',
  description = 'There is no data to display right now.',
  action = null,
  className = '',
}) => {
  return (
    <div className={`flex flex-col items-center justify-center p-12 text-center rounded-[16px] border border-dashed border-[#24413A] bg-[#11211D]/50 ${className}`}>
      <div className="w-14 h-14 rounded-[14px] bg-[#18302A] border border-[#24413A] text-[#16A085] flex items-center justify-center mb-4 shadow-sm">
        <Icon size={28} />
      </div>
      <h3 className="text-base font-bold text-[#EFF1F0] font-heading mb-1.5">
        {title}
      </h3>
      <p className="text-sm text-[#9AA39F] max-w-sm mb-6 leading-relaxed">
        {description}
      </p>
      {action && <div>{action}</div>}
    </div>
  );
};

export default EmptyState;
