// client/src/components/chat/ChatSidebar.jsx
// The left panel: "New chat" button and the user's chats, grouped by day.
// On phones it slides in from the left (the CSS in Chat.css does the sliding).

import { CloseIcon, PlusIcon } from './icons.jsx';

const DAY = 24 * 60 * 60 * 1000;

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

// Puts each chat in "Today", "Yesterday", "Previous 7 days" or "Older". The list keeps its order.
function groupChats(chats) {
  const groups = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 days', items: [] },
    { label: 'Older', items: [] },
  ];
  const today = startOfDay(new Date());

  for (const chat of chats) {
    const date = new Date(chat.created_at);
    // An invalid date goes to "Older". Round, because a day can be 23 or 25 hours long.
    const daysAgo = Number.isNaN(date.getTime()) ? Infinity : Math.round((today - startOfDay(date)) / DAY);

    if (daysAgo <= 0) groups[0].items.push(chat);
    else if (daysAgo === 1) groups[1].items.push(chat);
    else if (daysAgo <= 7) groups[2].items.push(chat);
    else groups[3].items.push(chat);
  }

  return groups.filter((group) => group.items.length > 0);
}

export default function ChatSidebar({
  chats,
  loading,
  activeChatId,
  disabled,
  isOpen,
  onNewChat,
  onSelectChat,
  onClose,
}) {
  return (
    // Chat.jsx points its menu button to this id with aria-controls, so the id must stay the same.
    <aside id="chat-sidebar" className={isOpen ? 'chat-sidebar is-open' : 'chat-sidebar'}>
      <div className="chat-sidebar__top">
        <button type="button" className="chat-new-button" onClick={onNewChat} disabled={disabled}>
          <PlusIcon width={18} height={18} />
          <span>New chat</span>
        </button>
        {/* This close button is visible on phones only (see Chat.css). */}
        <button
          type="button"
          className="chat-sidebar__close"
          onClick={onClose}
          aria-label="Close chat list"
        >
          <CloseIcon />
        </button>
      </div>

      <nav className="chat-sidebar__nav" aria-label="Your chats">
        {loading ? (
          <p className="chat-sidebar__note" role="status">
            Loading chats...
          </p>
        ) : chats.length === 0 ? (
          <p className="chat-sidebar__note">No chats yet. Start your first one!</p>
        ) : (
          groupChats(chats).map((group) => (
            <section key={group.label} className="chat-group">
              <h2 className="chat-group__label">{group.label}</h2>
              <ul className="chat-list">
                {group.items.map((chat) => {
                  // The URL gives chatId as a string, the database gives id as a number.
                  const isActive = String(chat.id) === activeChatId;
                  return (
                    <li key={chat.id}>
                      <button
                        type="button"
                        className={isActive ? 'chat-list__button is-active' : 'chat-list__button'}
                        onClick={() => onSelectChat(chat.id)}
                        disabled={disabled}
                        aria-current={isActive ? 'page' : undefined}
                        title={chat.title}
                      >
                        <span className="chat-list__title">{chat.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </nav>
    </aside>
  );
}
