// client/src/components/chat/MessageInput.jsx
// Chat composer: one rounded panel with the message box, a PDF button, the study mode and Send.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpIcon, CloseIcon, PaperclipIcon } from './icons.jsx';

const SHOW_COUNTER_FROM = 3500;
const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

const STUDY_MODES = [
  { value: 'tutor', label: 'Tutor' },
  { value: 'exam', label: 'Exam preparation' },
  { value: 'quiz', label: 'Quiz' },
  { value: 'simple', label: 'Simple explanations' },
];

function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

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

  // Grow the box with the text, up to the max-height in the CSS.
  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = 'auto';
    const borders = textarea.offsetHeight - textarea.clientHeight;
    textarea.style.height = `${textarea.scrollHeight + borders}px`;
  }, [value]);

  // After the answer arrives, put the cursor back in the message box.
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

  const length = value.length;
  const showCounter = length >= SHOW_COUNTER_FROM;
  const nearLimit = length >= maxLength - 100;
  // A message needs some text, even when a PDF is attached (the server asks a question about the PDF).
  const canSend = !disabled && value.trim().length > 0;

  let placeholder = 'Ask a question or discuss your study material...';
  if (waiting) placeholder = 'Generating response...';
  else if (attachment) placeholder = 'Ask something about this PDF...';

  return (
    <form className="chat-input" onSubmit={handleSubmit}>
      <div className="chat-input__inner">
        <div className="chat-composer">
          {attachment && (
            <div className="chat-attachment">
              <span className="chat-attachment__type">PDF</span>

              <div className="chat-attachment__info">
                <span className="chat-attachment__name">{attachment.name}</span>
                <span className="chat-attachment__size">{formatFileSize(attachment.size)}</span>
              </div>

              <button
                type="button"
                className="chat-attachment__remove"
                onClick={removeAttachment}
                disabled={disabled}
                aria-label="Remove attached PDF"
                title="Remove attachment"
              >
                <CloseIcon width={16} height={16} />
              </button>
            </div>
          )}

          <label className="chat-visually-hidden" htmlFor="chat-message">
            Your message
          </label>

          <textarea
            id="chat-message"
            ref={textareaRef}
            className="chat-input__textarea"
            rows={1}
            value={value}
            maxLength={maxLength}
            disabled={disabled}
            placeholder={placeholder}
            aria-describedby="chat-input-help"
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
          />

          <div className="chat-composer__toolbar">
            <div className="chat-composer__tools">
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
                className="chat-icon-button"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled}
                aria-label="Attach a PDF"
                title="Attach a PDF"
              >
                <PaperclipIcon />
              </button>

              <div className="chat-mode-selector">
                <label className="chat-visually-hidden" htmlFor="study-mode">
                  Study mode
                </label>
                <select
                  id="study-mode"
                  value={studyMode}
                  onChange={(event) => onStudyModeChange?.(event.target.value)}
                  disabled={disabled}
                  title="Study mode"
                >
                  {STUDY_MODES.map((mode) => (
                    <option key={mode.value} value={mode.value}>
                      {mode.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="chat-composer__send">
              {showCounter && (
                <span className={nearLimit ? 'chat-input__counter is-near-limit' : 'chat-input__counter'}>
                  {length} / {maxLength}
                </span>
              )}

              <button
                type="submit"
                className="chat-input__send"
                disabled={!canSend}
                aria-label={waiting ? 'Sending message' : 'Send message'}
                title="Send"
              >
                {waiting ? <span className="chat-spinner" aria-hidden="true" /> : <ArrowUpIcon width={20} height={20} />}
              </button>
            </div>
          </div>
        </div>

        {fileError && (
          <p className="chat-input__error" role="alert">
            {fileError}
          </p>
        )}

        <p id="chat-input-help" className="chat-input__help">
          <span className="chat-input__hint">Enter to send · Shift+Enter for a new line · </span>
          AI can make mistakes. Check important information.
        </p>
      </div>
    </form>
  );
}
