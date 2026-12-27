import React, { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import ChatWindow from './ChatWindow';
import { Button } from '../../../components/ui';

const ChatWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  if (isOpen) return <ChatWindow onClose={() => setIsOpen(false)} />;
  return (
    <Button variant="primary" size="lg" icon={MessageCircle} onClick={() => setIsOpen(true)} className="fixed bottom-6 right-6 z-50 shadow-raised">
      Help
    </Button>
  );
};

export default ChatWidget;
