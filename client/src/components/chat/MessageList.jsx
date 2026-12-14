// client/src/components/chat/MessageList.jsx
// The scrolling list of messages, plus the loading, empty and "Thinking..." states.

import { useEffect, useRef } from 'react';
import MessageBubble from './MessageBubble.jsx';
import { SparkIcon } from './icons.jsx';

// Ideas shown on a new chat. Clicking one only fills the message box: nothing is sent.
const SUGGESTIONS = [
  {
    title: 'Explain a topic simply',
    prompt: 'Explain the SOLID principles in simple words with one small example for each.',
  },
  {
    title: 'Quiz me',
    prompt: 'Quiz me with 5 multiple-choice questions on software engineering basics.',
  },
  {
    title: 'Plan my exam week',
    prompt: 'Make a 5-day study plan for my software engineering quiz next week.',
  },
  {
    title: 'Study from my slides',
    prompt: 'Summarize the key points of the attached lecture slides and list likely exam questions.',
  },
];

export default function MessageList({ messages, loading, hasChat, sending, onSuggest }) {
  const containerRef = useRef(null);

  // Always show the newest message. We set scrollTop on the container itself,
  // so only this list scrolls and not the whole page.
  useEffect(() => {
    const container = containerRef.current;
    if (container) container.scrollTop = container.scrollHeight;
  }, [messages, sending, loading]);

  let body;
  if (loading) {
    body = (
      <p className="chat-state" role="status">
        Loading messages...
      </p>
    );
  } else if (messages.length === 0 && !sending) {
    body = hasChat ? (
      <p className="chat-state">No messages yet. Type your first message below.</p>
    ) : (
      <div className="chat-welcome">
        <span className="chat-avatar chat-avatar--large" aria-hidden="true">
          <SparkIcon width={24} height={24} />
        </span>
        <h2 className="chat-welcome__title">What are we studying today?</h2>
        <p className="chat-welcome__text">
          Ask a question, attach a lecture PDF, or choose a study mode below.
        </p>
        <ul className="chat-suggestions">
          {SUGGESTIONS.map((suggestion) => (
            <li key={suggestion.title}>
              <button
                type="button"
                className="chat-suggestion"
                onClick={() => onSuggest?.(suggestion.prompt)}
              >
                <span className="chat-suggestion__title">{suggestion.title}</span>
                <span className="chat-suggestion__text">{suggestion.prompt}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  } else {
    body = (
      <ul className="chat-messages__list">
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            role={message.role}
            content={message.content}
            pending={Boolean(message.pending)}
          />
        ))}
        {sending && (
          <li className="chat-message chat-message--assistant" role="status" aria-label="The assistant is thinking">
            <span className="chat-avatar" aria-hidden="true">
              <SparkIcon width={16} height={16} />
            </span>
            <div className="chat-typing" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </li>
        )}
      </ul>
    );
  }

  return (
    <div className="chat-messages" ref={containerRef} role="log" aria-live="polite">
      {body}
    </div>
  );
}
