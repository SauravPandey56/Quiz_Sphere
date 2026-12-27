import React from 'react';
import { cx } from './Kit';

// QuizSphere's signature: the lettered answer bubble and the marks made on it.

export const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const BUBBLE_SIZES = { sm: 'size-5 text-[11px] border', md: 'size-6 text-[11px] border', lg: 'size-8 text-[13px] border-[1.5px]' };

/** One answer bubble. Decorative: the control or text beside it carries the meaning. */
export const Bubble = ({ letter, filled = false, size = 'md', className }) => (
  <span
    className={cx(
      'inline-flex shrink-0 items-center justify-center rounded-full font-medium leading-none transition-colors duration-150',
      BUBBLE_SIZES[size],
      filled ? 'border-ink bg-ink text-canvas' : 'border-control text-muted',
      className,
    )}
    aria-hidden="true"
  >
    {letter}
  </span>
);

export const isBlank = (response) => !response?.selectedOption;

const OUTCOME_DOTS = {
  right: 'border-ink bg-ink',
  wrong: 'border-danger bg-[linear-gradient(135deg,transparent_42%,var(--qs-danger)_42%_58%,transparent_58%)]',
  blank: 'border-control',
};
const Dot = ({ outcome }) => <span className={cx('size-3 shrink-0 rounded-full border-[1.5px]', OUTCOME_DOTS[outcome])} aria-hidden="true" />;

/** The recorded answers of one attempt as a row of bubbles: filled, struck through or empty. Long papers get a bar. */
export const AnswerStrip = ({ responses = [], className }) => {
  if (responses.length === 0) return null;
  const outcomes = responses.map((r) => (isBlank(r) ? 'blank' : r.isCorrect ? 'right' : 'wrong'));
  const count = (name) => outcomes.filter((o) => o === name).length;
  const label = `${count('right')} right, ${count('wrong')} wrong, ${count('blank')} left blank`;
  if (outcomes.length > 40) {
    return (
      <span role="img" aria-label={label} className={cx('flex h-2 w-full max-w-52 gap-0.5', className)}>
        {[['right', 'bg-ink'], ['wrong', 'bg-danger'], ['blank', 'bg-line-2']].map(([name, fill]) => count(name) > 0 && <span key={name} className={fill} style={{ flexGrow: count(name) }} />)}
      </span>
    );
  }
  return (
    <span role="img" aria-label={label} className={cx('flex flex-wrap gap-1', className)}>
      {outcomes.map((outcome, i) => <Dot key={i} outcome={outcome} />)}
    </span>
  );
};

/** Explains the strips above. */
export const AnswerKey = ({ className }) => (
  <ul className={cx('flex flex-wrap gap-x-5 gap-y-1 text-caption text-muted', className)}>
    {[['right', 'Right'], ['wrong', 'Wrong'], ['blank', 'Left blank']].map(([outcome, label]) => (
      <li key={outcome} className="flex items-center gap-2"><Dot outcome={outcome} />{label}</li>
    ))}
  </ul>
);

/** Red-pen tick or cross. */
export const PenMark = ({ right, size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-danger" aria-hidden="true">
    <path d={right ? 'M4 13.5c1.8 1.7 3.3 3.5 4.5 5.5C12 12.5 15.5 8 21 4.5' : 'M5 5c4.5 4 9 8.5 14 14M19 4.5C14 10 9.5 14 5 20'} />
  </svg>
);

/** A score ringed in red pen. The stroke is drawn once on mount. */
export const CircledScore = ({ children, className }) => (
  <span className={cx('relative inline-block px-10 pb-6 pt-5 font-serif text-lead text-danger', className)}>
    <svg viewBox="0 0 300 140" preserveAspectRatio="none" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="absolute inset-0 size-full" aria-hidden="true">
      <path pathLength="1" strokeDasharray="1" vectorEffect="non-scaling-stroke" className="pen-stroke" d="M58 84C20 60 60 14 152 10c92-4 142 28 134 66-8 36-78 56-150 54C62 128 14 106 20 66 25 34 66 16 122 9" />
    </svg>
    {children}
  </span>
);

/** Multiple-choice form control, set like a question. `options` → [{ value, title, text }]. */
export const ChoiceList = ({ name, options, value, onChange }) => (
  <div className="divide-y divide-line border-y border-line">
    {options.map((option, i) => {
      const selected = value === option.value;
      return (
        <label key={option.value} className="group flex min-h-14 cursor-pointer items-start gap-4 py-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink">
          <input type="radio" name={name} value={option.value} checked={selected} onChange={onChange} className="sr-only" />
          <Bubble letter={OPTION_LETTERS[i]} filled={selected} size="lg" className={selected ? '' : 'group-hover:border-ink group-hover:text-ink'} />
          <span className="min-w-0">
            <span className="block text-card"><span className={cx('highlight ml-0!', selected && 'highlight-on')}>{option.title}</span></span>
            <span className="mt-0.5 block pl-[5px] text-caption text-muted">{option.text}</span>
          </span>
        </label>
      );
    })}
  </div>
);

/** Numbered steps of a form. With `onStep`, finished steps can be reopened. */
export const Steps = ({ steps, current, onStep, label }) => (
  <ol aria-label={label} className="flex flex-wrap gap-x-7 gap-y-1">
    {steps.map((title, i) => {
      const done = i < current;
      const content = (
        <>
          <Bubble letter={i + 1} filled={done} className={i === current ? 'border-marker! bg-marker! text-on-marker!' : ''} />
          <span className={cx(i !== current && 'max-sm:sr-only')}>{title}</span>
          {done && <span className="sr-only">, done</span>}
        </>
      );
      const look = cx('flex min-h-11 items-center gap-2 text-sm', i === current ? 'font-medium' : 'text-muted');
      return (
        <li key={title} aria-current={i === current ? 'step' : undefined}>
          {done && onStep ? <button type="button" onClick={() => onStep(i)} className={cx(look, 'hover:text-ink')}>{content}</button> : <span className={look}>{content}</span>}
        </li>
      );
    })}
  </ol>
);
