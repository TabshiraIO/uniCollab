import { useEffect, useState } from 'react';
import './CourseGroupChat.css';

const API = '/api';

export default function CourseGroupChat({ course, notes = [] }) {
  const [group, setGroup] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [groupExists, setGroupExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');

  async function loadGroup() {
    try {
      const res = await fetch(`${API}/courses/${course.id}/group`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Could not load group');
      }

      setGroupExists(data.exists);
      setGroup(data.exists ? data.group : null);
    } catch (error) {
      alert(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadMessages(groupId) {
    try {
      const res = await fetch(
        `${API}/course-groups/${groupId}/messages`
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Could not load messages');
      }

      setMessages(data);
    } catch (error) {
      console.error(error);
    }
  }

  // Load the group whenever the selected course changes
  useEffect(() => {
    setLoading(true);
    setGroup(null);
    setGroupExists(false);
    setMessages([]);
    setMessage('');
    setSelectedMaterial('');
    setShowChat(false);

    loadGroup();
  }, [course.id]);

  // Load and refresh messages only when the user opens the chat
  useEffect(() => {
    if (!group || !group.is_member || !showChat) return;

    loadMessages(group.id);

    const interval = setInterval(() => {
      loadMessages(group.id);
    }, 3000);

    return () => clearInterval(interval);
  }, [group, showChat]);

  async function createGroup() {
    try {
      const res = await fetch(`${API}/courses/${course.id}/group`, {
        method: 'POST'
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Could not create group');
      }

      setGroupExists(true);
      setGroup(data.group);
      setShowChat(false);
    } catch (error) {
      alert(error.message);
    }
  }

  async function joinGroup() {
    if (!group) return;

    setJoining(true);

    try {
      const res = await fetch(
        `${API}/course-groups/${group.id}/join`,
        { method: 'POST' }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Could not join group');
      }

      await loadGroup();
      setShowChat(false);
    } catch (error) {
      alert(error.message);
    } finally {
      setJoining(false);
    }
  }

  async function sendMessage(e) {
    e.preventDefault();

    if (!message.trim() && !selectedMaterial) return;

    try {
      const res = await fetch(
        `${API}/course-groups/${group.id}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: message.trim(),
            material_id: selectedMaterial || null
          })
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Message could not be sent');
      }

      setMessage('');
      setSelectedMaterial('');
      await loadMessages(group.id);
    } catch (error) {
      alert(error.message);
    }
  }

  if (loading) {
    return <p>Loading course group...</p>;
  }

  return (
    <div className="course-group-chat">
      <h3>Course Group Chat</h3>

      {!groupExists && (
        <div className="group-empty">
          <p>No group exists for {course.code} yet.</p>
          <button onClick={createGroup}>
            Create Group Chat
          </button>
        </div>
      )}

      {groupExists && !group?.is_member && (
        <div className="group-empty">
          <p>A group already exists for {course.code}.</p>
          <p>{group?.member_count} student(s) have joined.</p>

          <button onClick={joinGroup} disabled={joining}>
            {joining ? 'Joining...' : 'Join Group Chat'}
          </button>
        </div>
      )}

      {groupExists && group?.is_member && !showChat && (
        <div className="group-empty">
          <p>You have joined the {course.code} group.</p>

          <button onClick={() => setShowChat(true)}>
            View Chat
          </button>
        </div>
      )}

      {groupExists && group?.is_member && showChat && (
        <>
          <div className="group-info">
            <span>{course.code} Group</span>
            <small>{group.member_count} member(s)</small>
          </div>

          <div className="group-messages">
            {messages.length === 0 && (
              <p className="chat-empty">
                No messages yet. Start the conversation!
              </p>
            )}

            {messages.map((msg) => (
              <div className="group-message" key={msg.id}>
                <strong>{msg.sender_name || 'Student'}</strong>

                {msg.content && <p>{msg.content}</p>}

                {msg.material_id && (
                  <a
                    href={`${API}/materials/${msg.material_id}/file`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Shared note: {
                      msg.material_title ||
                      msg.material_file_name ||
                      'View note'
                    }
                  </a>
                )}

                <small>
                  {new Date(msg.created_at).toLocaleString()}
                </small>
              </div>
            ))}
          </div>

          <form className="group-chat-form" onSubmit={sendMessage}>
            <select
              value={selectedMaterial}
              onChange={(e) => setSelectedMaterial(e.target.value)}
            >
              <option value="">
                Share a course note (optional)
              </option>

              {notes.map((note) => (
                <option key={note.id} value={note.id}>
                  {note.title}
                </option>
              ))}
            </select>

            <div className="chat-input-row">
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a message..."
              />

              <button type="submit">
                Send
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={() => setShowChat(false)}
            style={{ marginTop: '12px' }}
          >
            Back
          </button>
        </>
      )}
    </div>
  );
}
