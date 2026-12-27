import React, { useState } from 'react';
import { Section } from '../../../../components/ui';
import AnswerOptions from '../AnswerOptions';

/** The question as candidates see it. Selecting an option here changes nothing. */
const QuestionPreview = ({ formData, questionNumber, markDistributionType, quizTotalMarks, totalQuestions }) => {
  const [selected, setSelected] = useState(null);
  const marks = markDistributionType === 'individual'
    ? Number(formData.marks) || 1
    : Math.round((Number(quizTotalMarks || 0) / Math.max(totalQuestions, 1)) * 100) / 100;

  return (
    <Section title="Candidate view" titleId="qb-preview" aria-labelledby="qb-preview" actions={<span className="text-caption text-muted">{marks} {marks === 1 ? 'mark' : 'marks'}</span>}>
      <div className="pt-5">
        <p className="font-serif text-4xl leading-none"><span className="sr-only">Question </span>{questionNumber}</p>
        <p className="mb-6 mt-4 whitespace-pre-wrap break-words font-serif text-xl leading-8">
          {formData.text?.trim() || <span className="text-muted">Your question appears here as you type</span>}
        </p>
        <AnswerOptions
          name="qb-preview"
          value={selected}
          onChange={setSelected}
          options={formData.options.map((opt, idx) => ({ value: String(idx), text: opt.trim() || `Option ${idx + 1}` }))}
        />
        <p className="mt-5 text-caption text-muted">Candidates never see which answer is correct.</p>
      </div>
    </Section>
  );
};

export default QuestionPreview;
