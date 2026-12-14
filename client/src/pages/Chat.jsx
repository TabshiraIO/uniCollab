
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ChatSidebar from '../components/chat/ChatSidebar.jsx';
import MessageList from '../components/chat/MessageList.jsx';
import MessageInput from '../components/chat/MessageInput.jsx';
import { CloseIcon, MenuIcon } from '../components/chat/icons.jsx';
import { createChat, getMessages, listChats, sendMessage } from '../api/chats.js';
import '../components/chat/Chat.css';

const MAX_MESSAGE_LENGTH = 4000;

function getAttachmentLabel(file) {
  const safeName = (file?.name || 'document.pdf')
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    .replace(/[\r\n\0]/g, '')
    .slice(0, 150);

  return `[Attached PDF: ${safeName}]`;
}

export default function Chat() {
  const { chatId } = useParams();
  const navigate = useNavigate();

  const [chats, setChats] = useState([]);
  const [chatsLoading, setChatsLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(Boolean(chatId));
  const [draft, setDraft] = useState('');
  const [studyMode, setStudyMode] = useState('tutor');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [attachment, setAttachment] = useState(null);

  const chatIdRef = useRef(chatId);
  const loadedChatIdRef = useRef(null);
  const menuButtonRef = useRef(null);

  useEffect(() => {
    chatIdRef.current = chatId;
  }, [chatId]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await listChats();
        if (!cancelled) setChats(data.chats);
      } catch (loadError) {
        if (!cancelled) setError(loadError.message);
      } finally {
        if (!cancelled) setChatsLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!chatId) {
      loadedChatIdRef.current = null;
      setMessages([]);
      setMessagesLoading(false);
      return undefined;
    }

    if (loadedChatIdRef.current === chatId) {
      setMessagesLoading(false);
      return undefined;
    }

    let cancelled = false;

    async function load() {
      setMessagesLoading(true);
      setMessages([]);

      try {
        const data = await getMessages(chatId);
        if (cancelled) return;

        setMessages(data.messages);
        loadedChatIdRef.current = chatId;
      } catch (loadError) {
        if (cancelled) return;

        setError(loadError.message);

        if (loadError.status === 400 || loadError.status === 404) {
          navigate('/chat', { replace: true });
        }
      } finally {
        if (!cancelled) setMessagesLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [chatId, navigate]);

  useEffect(() => {
    if (!sidebarOpen) return undefined;

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  function closeSidebar() {
    setSidebarOpen(false);
  }

  function handleNewChat() {
    setSidebarOpen(false);
    navigate('/chat');
  }

  function handleSelectChat(id) {
    setSidebarOpen(false);
    navigate(`/chat/${id}`);
  }

  // A suggestion card only fills the message box and puts the cursor there. Nothing is sent.
  function handleSuggest(prompt) {
    setDraft(prompt);
    document.getElementById('chat-message')?.focus();
  }

  async function handleSend() {
    const text = draft.trim();
    const selectedFile = attachment;

    if (!text || sending || messagesLoading) return;

    setError('');
    setNotice('');
    setSending(true);
    setDraft('');

    const tempId = `temp-${Date.now()}`;
    const displayedUserText = selectedFile
      ? `${text}\n\n${getAttachmentLabel(selectedFile)}`
      : text;

    setMessages((previous) => [
      ...previous,
      {
        id: tempId,
        role: 'user',
        content: displayedUserText,
        created_at: new Date().toISOString(),
        pending: true,
      },
    ]);

    const startedOnChatId = chatId;
    let targetChatId = chatId;
    let createdChat = null;

    const stillHere = () =>
      (chatIdRef.current || '') === (startedOnChatId || '');

    try {
      if (!targetChatId) {
        const created = await createChat();
        createdChat = created.chat;
        targetChatId = String(created.chat.id);

        setChats((previous) => [createdChat, ...previous]);
      }

      // The fourth argument is the selected PDF, or null for a normal message.
      const result = await sendMessage(
        targetChatId,
        text,
        studyMode,
        selectedFile
      );

      setChats((previous) => {
        const exists = previous.some(
          (chat) => chat.id === result.chat.id
        );

        return exists
          ? previous.map((chat) =>
              chat.id === result.chat.id ? result.chat : chat
            )
          : [result.chat, ...previous];
      });

      // The upload succeeded, so clear the attachment.
      setAttachment((current) =>
        current === selectedFile ? null : current
      );

      if (result.documentNotice) {
        setNotice(result.documentNotice);
      }

      if (stillHere()) {
        setMessages((previous) =>
          previous
            .filter((message) => message.id !== tempId)
            .concat(result.userMessage, result.assistantMessage)
        );

        if (createdChat) {
          loadedChatIdRef.current = targetChatId;
          navigate(`/chat/${targetChatId}`);
        }
      }
    } catch (sendError) {
      setError(sendError.message);

      if (stillHere()) {
        setMessages((previous) =>
          previous.filter((message) => message.id !== tempId)
        );

        // Restore the message text. Keep the PDF selected for retry.
        setDraft(text);

        if (createdChat) {
          loadedChatIdRef.current = targetChatId;
          navigate(`/chat/${targetChatId}`);
        }
      }
    } finally {
      setSending(false);
    }
  }

  let title = 'New chat';

  if (chatId) {
    const current = chats.find(
      (chat) => String(chat.id) === chatId
    );

    title = current ? current.title : 'Chat';
  }

  return (
    <div className="chat-page">
      <ChatSidebar
        chats={chats}
        loading={chatsLoading}
        activeChatId={chatId}
        disabled={sending}
        isOpen={sidebarOpen}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onClose={closeSidebar}
      />

      {sidebarOpen && (
        <div
          className="chat-overlay"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <section className="chat-main" aria-label="Conversation">
        <header className="chat-header">
          <button
            ref={menuButtonRef}
            type="button"
            className="chat-menu-button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open chat list"
            aria-expanded={sidebarOpen}
            aria-controls="chat-sidebar"
          >
            <MenuIcon />
          </button>

          <h1 className="chat-header__title">{title}</h1>
        </header>

        {error && (
          <div className="chat-error" role="alert">
            <span>{error}</span>

            <button
              type="button"
              className="chat-error__close"
              onClick={() => setError('')}
              aria-label="Dismiss error"
            >
              <CloseIcon width={16} height={16} />
            </button>
          </div>
        )}

        {notice && (
          <div className="chat-notice" role="status">
            <span>{notice}</span>

            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notice"
            >
              <CloseIcon width={16} height={16} />
            </button>
          </div>
        )}

        <MessageList
          messages={messages}
          loading={messagesLoading}
          hasChat={Boolean(chatId)}
          sending={sending}
          onSuggest={handleSuggest}
        />

        <MessageInput
          value={draft}
          onChange={setDraft}
          onSend={handleSend}
          disabled={sending || messagesLoading}
          waiting={sending}
          maxLength={MAX_MESSAGE_LENGTH}
          studyMode={studyMode}
          onStudyModeChange={setStudyMode}
          attachment={attachment}
          onAttachmentChange={setAttachment}
        />
      </section>
    </div>
  );
}
