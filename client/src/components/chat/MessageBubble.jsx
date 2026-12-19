// client/src/components/chat/MessageBubble.jsx
// One message. Assistant answers are shown as Markdown, user messages as plain text.

import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CheckIcon, CopyIcon, FileIcon, SparkIcon } from './icons.jsx';

// A message with a PDF ends with "[Attached PDF: name]" (added by Chat.jsx and the server).
// We cut it off here and show it as a small file card instead of raw text.
const ATTACHMENT_PATTERN = /\n*\[Attached PDF: ([^\]\n]+)\]\s*$/;

function splitAttachment(content) {
  const match = ATTACHMENT_PATTERN.exec(content);
  if (!match) return { text: content, fileName: '' };
  return { text: content.slice(0, match.index), fileName: match[1] };
}

// Copies text and shows "Copied" for a moment.
function useCopy() {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return; // the browser blocked it: do nothing
    }
    setCopied(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1800);
  }

  return [copied, copy];
}

// Replaces the plain <pre> of Markdown code blocks: a header with the language and a Copy button.
function CodeBlock({ children }) {
  const preRef = useRef(null);
  const [copied, copy] = useCopy();
  const language = /language-([\w-]+)/.exec(children?.props?.className || '')?.[1];

  return (
    <div className="chat-code">
      <div className="chat-code__bar">
        <span className="chat-code__language">{language || 'code'}</span>
        <button
          type="button"
          className="chat-code__copy"
          onClick={() => copy(preRef.current?.innerText ?? '')}
          aria-label="Copy code"
        >
          {copied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre ref={preRef}>{children}</pre>
    </div>
  );
}

// Wide tables scroll inside their own box instead of widening the page.
function Table({ children }) {
  return (
    <div className="chat-table-wrap">
      <table>{children}</table>
    </div>
  );
}

// Defined once, outside the component, so React does not rebuild it on every render.
const MARKDOWN_COMPONENTS = { pre: CodeBlock, table: Table };

export default function MessageBubble({ role, content, pending }) {
  const [copied, copy] = useCopy();

  if (role === 'assistant') {
    return (
      <li className="chat-message chat-message--assistant">
        <span className="chat-avatar" aria-hidden="true">
          <SparkIcon width={16} height={16} />
        </span>
        <div className="chat-message__body">
          {/* react-markdown does not run raw HTML from the AI, so this is safe by default. */}
          <div className="chat-markdown">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
              {content}
            </ReactMarkdown>
          </div>
          <div className="chat-message__actions">
            <button
              type="button"
              className="chat-action"
              onClick={() => copy(content)}
              aria-label="Copy answer"
            >
              {copied ? <CheckIcon width={15} height={15} /> : <CopyIcon width={15} height={15} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </li>
    );
  }

  // User text is shown as plain text (never as HTML). The CSS keeps the new lines.
  const { text, fileName } = splitAttachment(content);

  return (
    <li className={pending ? 'chat-message chat-message--user is-pending' : 'chat-message chat-message--user'}>
      {fileName && (
        <div className="chat-file">
          <span className="chat-file__icon">
            <FileIcon width={16} height={16} />
          </span>
          <span className="chat-file__name">{fileName}</span>
        </div>
      )}
      {text && <p className="chat-message__text">{text}</p>}
    </li>
  );
}
