import { useEffect, useRef } from "react";
import Message from "./Message.jsx";

import { Terminal, Server, Shield, Lightbulb } from "lucide-react";

const SUGGESTIONS = [
  { title: "Build a REST API", desc: "with Node.js and Express", icon: <Server size={16} strokeWidth={1.5} /> },
  { title: "Debug this error", desc: "Help me fix a React issue", icon: <Terminal size={16} strokeWidth={1.5} /> },
  { title: "Explain concepts", desc: "Like Java inheritance", icon: <Lightbulb size={16} strokeWidth={1.5} /> },
  { title: "Review my code", desc: "Check for best practices", icon: <Shield size={16} strokeWidth={1.5} /> },
];

export default function ChatWindow({ messages, isLoading, error, onHintClick, onApprovalAction, activeWorkspace }) {
  const bottomRef = useRef(null);

  // Auto-scroll to the latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading, error]);

  const isEmpty = messages.length === 0 && !isLoading;

  return (
    <div className="chat-window">
      {isEmpty ? (
        <div className="welcome">
          <span className="welcome-eyebrow">DEVAGENT</span>
          <h2>What do you want to work on?</h2>
          <p>
            Ask about coding, debugging, architecture, or best practices.
          </p>
          <ul className="welcome-list">
            {SUGGESTIONS.map((suggestion, idx) => (
              <li key={idx}>
                <button
                  className="welcome-row"
                  onClick={() => onHintClick(suggestion.title)}
                >
                  <span className="welcome-row-icon">{suggestion.icon}</span>
                  <span className="welcome-row-text">
                    <span className="welcome-row-title">{suggestion.title}</span>
                    <span className="welcome-row-desc">{suggestion.desc}</span>
                  </span>
                  <span className="welcome-row-hint" aria-hidden="true">↵</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="messages">
          {messages.map((msg, index) => (
            <Message 
              key={index} 
              role={msg.role} 
              content={msg.content} 
              requiresApproval={msg.requiresApproval} 
              approval={msg.approval} 
              onApprovalAction={onApprovalAction} 
            />
          ))}

          {isLoading && (
            <div className="message message--ai">
              <div className="message-avatar">D</div>
              <div className="message-content">
                <div className="loading-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="error-banner">
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="8" cy="8" r="7" stroke="currentColor" strokeWidth="1.5" />
                <path d="M8 4.5V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="8" cy="11.5" r="0.75" fill="currentColor" />
              </svg>
              {error}
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      )}
    </div>
  );
}
