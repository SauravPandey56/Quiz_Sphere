import React, { useContext } from 'react';
import { AuthContext } from '../../features/auth/context/AuthContext';
import QuizSphereLogo from '../logo/QuizSphereLogo';
import ContactForm from '../common/ContactForm';
import ContactLinks from '../common/ContactLinks';

const Footer = ({ className = '' }) => {
  const { user } = useContext(AuthContext) || {};
  return (
    <footer className={`border-t border-line bg-surface ${className}`}>
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-16">
        <div>
          <QuizSphereLogo />
          <p className="mt-4 mb-6 max-w-sm text-sm text-muted">Exam management for institutions: build quizzes, run them securely and understand the results.</p>
          <ContactLinks />
          <p className="mt-6 text-caption text-muted">© {new Date().getFullYear()} Saurav Pandey</p>
        </div>
        <div>
          <h2 className="mb-4 text-section">Send feedback</h2>
          <ContactForm user={user} />
        </div>
      </div>
    </footer>
  );
};

export default Footer;
