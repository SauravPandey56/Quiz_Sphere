import React, { useEffect, useRef } from 'react';
import { Bubble, OPTION_LETTERS, cx } from '../../../components/ui';
import { optionValue } from './AnswerOptions';

/**
 * The answer sheet: every question with the bubble you filled, so it shows what
 * you answered and not only that you did. A red ? marks a question to come back
 * to, the highlighter the one that is open.
 */
const QuestionPalette = ({ questions, responses, reviewMarks, currentIndex, onSelect }) => {
  const currentRef = useRef(null);
  useEffect(() => {
    // Keep the open question in sight inside a scrolling sheet, never move the page.
    const row = currentRef.current;
    const box = row?.closest('.overflow-y-auto');
    if (!box) return;
    const offset = row.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (offset < 0 || offset > box.clientHeight - row.offsetHeight) box.scrollTop += offset - box.clientHeight / 2;
  }, [currentIndex]);

  return (
    <div className="@container/sheet">
      <ol className="@md/sheet:columns-2 @md/sheet:gap-6">
        {questions.map((q, i) => {
          const answer = responses[q._id];
          const letter = OPTION_LETTERS[q.options.findIndex((opt) => optionValue(opt) === answer)];
          const isMarked = Boolean(reviewMarks[q._id]);
          const isCurrent = i === currentIndex;
          return (
            <li key={q._id} className="break-inside-avoid">
              <button
                ref={isCurrent ? currentRef : undefined}
                type="button"
                onClick={() => onSelect(i)}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`Question ${i + 1}, ${answer === undefined ? 'not answered' : `answered ${letter}`}${isMarked ? ', marked for review' : ''}`}
                className="group flex h-8 w-full items-center gap-1.5 text-left focus-visible:-outline-offset-2 max-lg:h-11"
              >
                <span className="mr-1 h-1 w-2.5 shrink-0 bg-ink" aria-hidden="true" />
                <span className={cx('mr-0.5 inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-[2px] text-label', isCurrent ? 'bg-marker text-on-marker' : 'group-hover:bg-surface-3')}>{i + 1}</span>
                <span className="flex flex-wrap gap-1">
                  {q.options.map((opt, k) => <Bubble key={k} letter={OPTION_LETTERS[k]} filled={letter === OPTION_LETTERS[k]} size="sm" />)}
                </span>
                {isMarked && <span className="ml-auto pr-4 font-serif text-xl font-medium leading-none text-danger" aria-hidden="true">?</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default QuestionPalette;
