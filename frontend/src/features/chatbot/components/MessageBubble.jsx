import React from 'react';
import { cx } from '../../../components/ui';

const MessageBubble = ({ message }) => {
  const isUser = message.sender === 'user';
  const time = new Date(message.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return (
    <div className={cx('animate-enter mb-3 flex', isUser ? 'justify-end' : 'justify-start')}>
      <div className={cx('max-w-[84%] rounded-card px-4 py-3 text-sm', isUser ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-surface-3 text-ink')}>
        <span className="sr-only">{isUser ? 'You: ' : 'Assistant: '}</span>
        {message.text}
        <span className={cx('mt-1 block text-right text-caption', isUser ? 'text-white/80' : 'text-muted')}>{time}</span>
      </div>
    </div>
  );
};

export default MessageBubble;
