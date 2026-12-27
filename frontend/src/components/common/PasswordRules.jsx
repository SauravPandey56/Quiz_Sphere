import React from 'react';
import { Check } from 'lucide-react';
import { cx } from '../ui';

// Same rule as the server's validatePassword.
const PASSWORD_RULES = [
  { label: '8 or more characters', test: (v) => v.length >= 8 },
  { label: 'Lower and upper case letters', test: (v) => /[a-z]/.test(v) && /[A-Z]/.test(v) },
  { label: 'A number', test: (v) => /\d/.test(v) },
  { label: 'A symbol, like ! or #', test: (v) => /[!@#$%^&*()_+~`|}{[\]:;?><,./=-]/.test(v) },
];

export const isValidPassword = (password) => PASSWORD_RULES.every((rule) => rule.test(password));

/** Live checklist under a new-password field. */
const PasswordRules = ({ password }) => (
  <ul className="mt-3 grid gap-x-4 gap-y-1.5 sm:grid-cols-2" aria-label="Password needs">
    {PASSWORD_RULES.map((rule) => {
      const met = rule.test(password);
      return (
        <li key={rule.label} className={cx('flex items-center gap-2 text-caption transition-colors', met ? 'text-ink' : 'text-muted')}>
          <span className={cx('inline-flex size-4 shrink-0 items-center justify-center rounded-full', met ? 'bg-ink text-canvas' : 'border border-control')} aria-hidden="true">{met && <Check size={11} strokeWidth={3} />}</span>
          {rule.label}<span className="sr-only">{met ? ' (done)' : ' (missing)'}</span>
        </li>
      );
    })}
  </ul>
);

export default PasswordRules;
