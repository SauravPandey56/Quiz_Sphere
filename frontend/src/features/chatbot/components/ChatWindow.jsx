import React, { useRef, useEffect, useState } from 'react';
import { Send, Trash2, X } from 'lucide-react';
import MessageBubble from './MessageBubble';
import { LogoMark } from '../../../components/logo/QuizSphereLogo';
import { Button, IconButton, fieldClass } from '../../../components/ui';
import { getBotResponse } from '../services/chatbotLogic';

const ChatWindow = ({ onClose }) => {
  const [messages, setMessages] = useState(() => {
    const saved = localStorage.getItem('quizsphere_chat');
    if (saved) return JSON.parse(saved);
    return [{ text: "Hello, and welcome to the Quiz Assistant. How can I help you today?", sender: 'bot', timestamp: Date.now() }];
  });
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('quizsphere_chat', JSON.stringify(messages));
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    scrollToBottom();
  }, [isTyping]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSend = (text) => {
    if (!text.trim()) return;

    // Add user message
    const newMsg = { text: text.trim(), sender: 'user', timestamp: Date.now() };
    setMessages(prev => [...prev, newMsg]);
    setInput('');
    setIsTyping(true);

    // Simulate network delay and thinking
    const delay = Math.floor(Math.random() * 500) + 700; // 700-1200ms
    setTimeout(() => {
      const response = getBotResponse(text.trim());
      setMessages(prev => [...prev, { text: response, sender: 'bot', timestamp: Date.now() }]);
      setIsTyping(false);
    }, delay);
  };

  const clearChat = () => {
    if (window.confirm('Are you sure you want to clear chat history?')) {
      const resetMsg = [{ text: "Chat cleared. How can I help you?", sender: 'bot', timestamp: Date.now() }];
      setMessages(resetMsg);
      localStorage.setItem('quizsphere_chat', JSON.stringify(resetMsg));
    }
  };

  const quickSuggestions = ["Start Quiz", "Login Help", "View Results", "Contact Admin"];

  return (
    <section aria-label="Quiz Assistant" className="animate-dialog fixed inset-x-3 bottom-3 z-50 flex h-[min(560px,85dvh)] flex-col overflow-hidden rounded-dialog border border-line bg-surface shadow-overlay sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[370px]">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <LogoMark size={26} className="text-primary dark:text-white" />
        <div className="min-w-0 flex-1">
          <h2 className="text-card">Quiz Assistant</h2>
          <p className="text-caption text-muted">Automated answers</p>
        </div>
        <IconButton size="sm" icon={Trash2} label="Clear chat" onClick={clearChat} />
        <IconButton size="sm" icon={X} label="Close chat" onClick={onClose} />
      </header>

      <div className="flex-1 overflow-y-auto scroll-thin p-4" aria-live="polite">
        {messages.map((m, i) => <MessageBubble key={i} message={m} />)}
        {isTyping && (
          <div className="mb-3 flex w-fit items-center gap-1.5 rounded-card rounded-bl-md bg-surface-3 px-4 py-4" role="status" aria-label="Assistant is typing">
            {[0, 0.15, 0.3].map((delay) => <span key={delay} className="size-1.5 animate-bounce rounded-full bg-faint" style={{ animationDelay: `${delay}s` }} />)}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {!isTyping && (
        <div className="flex flex-wrap gap-2 px-4 pb-3">
          {quickSuggestions.map((s) => <Button key={s} size="sm" onClick={() => handleSend(s)}>{s}</Button>)}
        </div>
      )}

      <form onSubmit={(e) => { e.preventDefault(); handleSend(input); }} className="flex gap-2 border-t border-line p-3">
        <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question" aria-label="Your question" className={fieldClass} />
        <Button type="submit" variant="primary" icon={Send} disabled={!input.trim()}><span className="sr-only">Send</span></Button>
      </form>
    </section>
  );
};

export default ChatWindow;
