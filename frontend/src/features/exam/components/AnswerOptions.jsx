import React from 'react';
import { Bubble, OPTION_LETTERS, cx } from '../../../components/ui';

export const optionValue = (opt) => (typeof opt === 'object' && opt !== null ? (opt.value ?? opt.id ?? opt._id ?? opt.text ?? '') : String(opt ?? ''));
export const optionText = (opt) => (typeof opt === 'object' && opt !== null ? (opt.text ?? opt.label ?? opt.title ?? opt.value ?? '') : String(opt ?? ''));

/**
 * Single-choice answers as candidates see them: fill the bubble, highlight the
 * line. Also used by the question builder's preview. `options` → [{ value, text }].
 */
const AnswerOptions = ({ name, options, value, onChange }) => (
  <div className="divide-y divide-line border-y border-line">
    {options.map((opt, idx) => {
      const selected = value === opt.value;
      return (
        <label key={idx} className="group flex min-h-16 cursor-pointer items-center gap-4 py-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink sm:gap-5">
          <input type="radio" name={name} value={opt.value} checked={selected} onChange={() => onChange(opt.value)} className="sr-only" />
          <Bubble letter={OPTION_LETTERS[idx]} filled={selected} size="lg" className={selected ? '' : 'group-hover:border-ink group-hover:text-ink'} />
          <span className="min-w-0 flex-1 text-base leading-7 sm:text-[1.0625rem]">
            <span className={cx('highlight ml-0! whitespace-pre-wrap break-words', selected && 'highlight-on')}>{opt.text}</span>
          </span>
        </label>
      );
    })}
  </div>
);

export default AnswerOptions;
