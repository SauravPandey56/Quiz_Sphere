import React, { useState } from 'react';
import { submitFeedback } from '../../services/feedbackService';
import { Alert, Button, Field, TextArea, TextInput } from '../ui';

/**
 * Message to the administrators (POST /api/feedback). `defaults` prefills any
 * of name, email and subject; signed-in users only see subject and message.
 */
const ContactForm = ({ user, defaults }) => {
  const initial = { name: user?.name || '', email: user?.email || '', subject: '', message: '', ...defaults };
  const [form, setForm] = useState(initial);
  const [status, setStatus] = useState('idle'); // idle | sending | sent
  const [error, setError] = useState('');

  const bind = (name) => ({
    name,
    value: form[name],
    onChange: (e) => setForm((prev) => ({ ...prev, [name]: e.target.value })),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    setError('');
    try {
      await submitFeedback(form);
      setForm({ ...initial, subject: '', message: '' });
      setStatus('sent');
    } catch (err) {
      setError(err.response?.data?.message || 'Your message was not sent. Check your connection and try again.');
      setStatus('idle');
    }
  };

  if (status === 'sent') {
    return (
      <div role="status" className="animate-enter py-8">
        <h3 className="font-serif text-title">Message sent</h3>
        <p className="mt-1 max-w-sm text-sm text-muted">It is now with the QuizSphere administrators.</p>
        <Button className="mt-6" onClick={() => setStatus('idle')}>Send another message</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      {!user && (
        <>
          <Field label="Name" required><TextInput {...bind('name')} type="text" autoComplete="name" /></Field>
          <Field label="Email" required><TextInput {...bind('email')} type="email" autoComplete="email" /></Field>
        </>
      )}
      <Field label="Subject" required className="sm:col-span-2"><TextInput {...bind('subject')} type="text" /></Field>
      <Field label="Message" required className="sm:col-span-2"><TextArea {...bind('message')} rows={5} /></Field>
      {error && <Alert tone="danger" className="sm:col-span-2">{error}</Alert>}
      <div className="sm:col-span-2">
        <Button type="submit" variant="primary" loading={status === 'sending'} className="w-full sm:w-auto">Send message</Button>
      </div>
    </form>
  );
};

export default ContactForm;
