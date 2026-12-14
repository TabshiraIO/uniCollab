
// client/src/components/chat/MessageInput.jsx
// Chat composer with PDF attachment support.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const SHOW_COUNTER_FROM = 3500;
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

export default function MessageInput({
  value,
  onChange,
  onSend,
  disabled,
  waiting,
  maxLength,
  studyMode = 'tutor',
  onStudyModeChange,
  attachment,
  onAttachmentChange,
}) {
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const wasWaitingRef = useRef(waiting);
  const [fileError, setFileError] = useState('');

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = 'auto';
    const borders = textarea.offsetHeight - textarea.clientHeight;
    textarea.style.height = `${textarea.scrollHeight + borders}px`;
  }, [value]);

  useEffect(() => {
    if (wasWaitingRef.current && !waiting && textareaRef.current) {
      textareaRef.current.focus();
    }
    wasWaitingRef.current = waiting;
  }, [waiting]);

  function handleKeyDown(event) {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    onSend();
  }

  function handleFileSelect(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setFileError('');

    const isPdf =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');

    if (!isPdf) {
      setFileError('Please select a PDF file.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setFileError('The PDF must be smaller than 25 MB.');
      event.target.value = '';
      return;
    }

    onAttachmentChange?.(file);
    event.target.value = '';
  }

  function removeAttachment() {
    onAttachmentChange?.(null);
    setFileError('');
  }

  function formatFileSize(bytes) {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(0)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  const length = value.length;
  const showCounter = length >= SHOW_COUNTER_FROM;
  const nearLimit = length >= maxLength - 100;

  return (
    <form className="chat-input" onSubmit={handleSubmit}>
      <div className="chat-input__inner">

        <div className="chat-mode-selector">
          <label htmlFor="study-mode">Study mode</label>

          <select
            id="study-mode"
            value={studyMode}
            onChange={(event) => onStudyModeChange(event.target.value)}
            disabled={disabled}
          >
            <option value="tutor">Tutor</option>
            <option value="exam">Exam preparation</option>
            <option value="quiz">Quiz</option>
            <option value="simple">Simple explanations</option>
          </select>
        </div>

        {attachment && (
          <div className="chat-attachment">
            <div className="chat-attachment__details">
              <span className="chat-attachment__type">PDF</span>

              <div className="chat-attachment__info">
                <span className="chat-attachment__name">
                  {attachment.name}
                </span>
                <span className="chat-attachment__size">
                  {formatFileSize(attachment.size)}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="chat-attachment__remove"
              onClick={removeAttachment}
              disabled={disabled}
              aria-label="Remove attached PDF"
              title="Remove attachment"
            >
              ×
            </button>
          </div>
        )}

        <label className="chat-visually-hidden" htmlFor="chat-message">
          Your message
        </label>

        <div className="chat-input__row">
          <textarea
            id="chat-message"
            ref={textareaRef}
            className="chat-input__textarea"
            rows={1}
            value={value}
            maxLength={maxLength}
            disabled={disabled}
            placeholder={
              waiting
                ? 'Generating response...'
                : 'Ask a question or discuss your study material...'
            }
            aria-describedby="chat-input-help"
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
          />

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="chat-visually-hidden"
            onChange={handleFileSelect}
            disabled={disabled}
            tabIndex={-1}
            aria-label="Choose a PDF file"
          />

          <button
            type="button"
            className="chat-input__attach"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
            aria-label="Attach a PDF"
            title="Attach PDF"
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
            </svg>
          </button>

          <button
            type="submit"
            className="chat-input__send"
            disabled={disabled || (!value.trim() && !attachment)}
          >
            {waiting ? 'Sending...' : 'Send'}
          </button>
        </div>

        {fileError && (
          <p className="chat-input__error" role="alert">
            {fileError}
          </p>
        )}

        <p id="chat-input-help" className="chat-input__help">
          {showCounter ? (
            <span
              className={
                nearLimit
                  ? 'chat-input__counter is-near-limit'
                  : 'chat-input__counter'
              }
            >
              {length} / {maxLength}
            </span>
          ) : (
            <span className="chat-input__hint">
              Enter to send · Shift+Enter for a new line
            </span>
          )}
        </p>
      </div>
    </form>
  );
}
