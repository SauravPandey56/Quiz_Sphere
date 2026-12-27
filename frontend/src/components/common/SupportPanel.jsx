import React, { useState } from 'react';
import { submitFeedback } from '../../services/feedbackService';
import { Alert, Bubble, Button, Field, Panel, PanelHeader, Section, SelectInput, TextArea } from '../ui';
import ContactLinks from './ContactLinks';

const RATINGS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Feedback form (POST /api/feedback) and contact links for signed-in users. */
const SupportPanel = ({ user }) => {
  const [form, setForm] = useState({ category: '', rating: 5, message: '' });
  const [status, setStatus] = useState('idle'); // idle | sending | sent
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    setError('');
    try {
      await submitFeedback({
        name: user.name,
        email: user.email,
        subject: `[${form.category.toUpperCase()}] Rating: ${form.rating}/5`,
        message: form.message,
      });
      setForm({ category: '', rating: 5, message: '' });
      setStatus('sent');
    } catch (err) {
      setError(err.response?.data?.message || 'Your feedback was not sent. Check your connection and try again.');
      setStatus('idle');
    }
  };

  return (
    <div className="grid items-start gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Panel>
        <PanelHeader title="Send feedback" description={`Sent as ${user.name} (${user.email})`} />
        <div className="px-5 pb-6 sm:px-6">
          {status === 'sent' ? (
            <div role="status" className="animate-enter py-6">
              <p className="font-serif text-title">Thank you for your feedback</p>
              <p className="mt-1 text-sm text-muted">It is now with the QuizSphere administrators.</p>
              <Button className="mt-6" onClick={() => setStatus('idle')}>Send more feedback</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <Field label="What is it about?" required>
                <SelectInput value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option value="">Choose a topic</option>
                  <option value="bug">Something is broken</option>
                  <option value="feature">Feature request</option>
                  <option value="ui">Design suggestion</option>
                  <option value="general">General feedback</option>
                </SelectInput>
              </Field>
              <fieldset>
                <legend className="mb-1 text-label">How is QuizSphere working for you?</legend>
                <div className="flex flex-wrap items-center gap-x-3">
                  <div className="-ml-1.5 flex">
                    {RATINGS.map((label, i) => (
                      <label key={label} title={label} className="group inline-flex size-11 cursor-pointer items-center justify-center rounded-control has-focus-visible:outline-2 has-focus-visible:outline-ink">
                        <input type="radio" name="rating" value={i + 1} checked={form.rating === i + 1} onChange={() => setForm({ ...form, rating: i + 1 })} className="sr-only" />
                        <Bubble size="lg" letter={i + 1} filled={form.rating === i + 1} className={form.rating === i + 1 ? '' : 'group-hover:border-ink group-hover:text-ink'} />
                        <span className="sr-only">{i + 1} of 5, {label}</span>
                      </label>
                    ))}
                  </div>
                  <span className="text-sm text-muted" aria-hidden="true">{RATINGS[form.rating - 1]}</span>
                </div>
              </fieldset>
              <Field label="Message" required hint="For a problem, tell us what you did and what happened.">
                <TextArea rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              </Field>
              {error && <Alert tone="danger">{error}</Alert>}
              <Button type="submit" variant="primary" loading={status === 'sending'} className="w-full sm:w-auto">Send feedback</Button>
            </form>
          )}
        </div>
      </Panel>
      <Section title="Get in touch" description="Reach the developer of QuizSphere directly"><ContactLinks /></Section>
    </div>
  );
};

export default SupportPanel;
