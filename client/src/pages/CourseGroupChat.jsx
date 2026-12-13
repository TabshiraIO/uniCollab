import { useCallback, useEffect, useRef, useState } from 'react';
import './CourseGroupChat.css';

const API = '/api';
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_RECORDING_SECONDS = 180;

function formatTime(value) {
  if (!value) return '';

  return new Date(value).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRecordingTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${String(minutes).padStart(2, '0')}:${String(
    remainingSeconds
  ).padStart(2, '0')}`;
}

function isAudio(message) {
  return (
    message.message_type === 'voice' ||
    message.attachment_mime_type?.startsWith('audio/')
  );
}

function isImage(message) {
  return message.attachment_mime_type?.startsWith('image/');
}

function getAttachmentIcon(message) {
  if (message.attachment_mime_type?.startsWith('image/')) {
    return '🖼️';
  }

  if (message.attachment_mime_type?.includes('pdf')) {
    return '📄';
  }

  return '📎';
}

export default function CourseGroupChat({ course, notes = [] }) {
  const [group, setGroup] = useState(null);
  const [showChat, setShowChat] = useState(false);
  const [groupExists, setGroupExists] = useState(false);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [sending, setSending] = useState(false);

  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [attachment, setAttachment] = useState(null);

  const [recording, setRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);

  const [error, setError] = useState('');
  const [openMessageMenu, setOpenMessageMenu] = useState(null);
  const [deletingMessage, setDeletingMessage] = useState(null);

  const messagesContainerRef = useRef(null);
  const fileInputRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  // Scroll only when the user is already near the bottom,
  // or when the chat is opened / the user sends a message.
  const shouldScrollRef = useRef(false);
  const firstMessageLoadRef = useRef(true);

  const readResponse = useCallback(async (res) => {
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.error || 'Request failed.');
    }

    return data;
  }, []);

  const scrollMessagesToBottom = useCallback(() => {
    const container = messagesContainerRef.current;

    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: 'smooth',
    });
  }, []);

  const isNearBottom = useCallback(() => {
    const container = messagesContainerRef.current;

    if (!container) return true;

    const remaining =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    return remaining < 120;
  }, []);

  const loadGroup = useCallback(async () => {
    const res = await fetch(`${API}/courses/${course.id}/group`);
    const data = await readResponse(res);

    setGroupExists(Boolean(data.exists));
    setGroup(data.exists ? data.group : null);

    return data;
  }, [course.id, readResponse]);

  const loadMessages = useCallback(
    async (groupId, forceScroll = false) => {
      try {
        const res = await fetch(
          `${API}/course-groups/${groupId}/messages`
        );

        const data = await readResponse(res);

        if (!Array.isArray(data)) {
          throw new Error('The server returned an invalid message list.');
        }

        const container = messagesContainerRef.current;
        const nearBottom = container ? isNearBottom() : true;

        setMessages((previousMessages) => {
          const previousLast =
            previousMessages[previousMessages.length - 1];

          const newLast = data[data.length - 1];

          const hasChanged =
            previousMessages.length !== data.length ||
            previousLast?.id !== newLast?.id;

          if (!hasChanged) {
            return previousMessages;
          }

          shouldScrollRef.current =
            forceScroll ||
            firstMessageLoadRef.current ||
            nearBottom;

          return data;
        });

        firstMessageLoadRef.current = false;
      } catch (loadError) {
        console.error('Could not load messages:', loadError);
      }
    },
    [isNearBottom, readResponse]
  );

  // Load the group when the selected course changes.
  useEffect(() => {
    let active = true;

    async function initializeGroup() {
      setLoading(true);
      setError('');
      setGroup(null);
      setGroupExists(false);
      setMessages([]);
      setMessage('');
      setSelectedMaterial('');
      setAttachment(null);
      setShowChat(false);
      setRecording(false);
      setRecordingTime(0);
      firstMessageLoadRef.current = true;
      shouldScrollRef.current = false;

      try {
        const res = await fetch(
          `${API}/courses/${course.id}/group`
        );

        const data = await readResponse(res);

        if (!active) return;

        setGroupExists(Boolean(data.exists));
        setGroup(data.exists ? data.group : null);
      } catch (loadError) {
        if (active) {
          setError(loadError.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    initializeGroup();

    return () => {
      active = false;
    };
  }, [course.id, readResponse]);

  // Load messages and poll only while the member has opened the chat.
  useEffect(() => {
    if (!group?.is_member || !showChat) {
      return undefined;
    }

    firstMessageLoadRef.current = true;
    shouldScrollRef.current = true;

    loadMessages(group.id, true);

    const interval = setInterval(() => {
      loadMessages(group.id, false);
    }, 3000);

    return () => clearInterval(interval);
  }, [group?.id, group?.is_member, showChat, loadMessages]);

  // Scroll the message panel only when loadMessages requests it.
  useEffect(() => {
    if (!shouldScrollRef.current) return;

    shouldScrollRef.current = false;

    requestAnimationFrame(() => {
      scrollMessagesToBottom();
    });
  }, [messages, scrollMessagesToBottom]);

  // Release microphone resources when leaving this component.
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }

      if (recorderRef.current?.state === 'recording') {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }

      streamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });
    };
  }, []);

  async function createGroup() {
    setCreating(true);
    setError('');

    try {
      const res = await fetch(
        `${API}/courses/${course.id}/group`,
        { method: 'POST' }
      );

      const data = await readResponse(res);

      setGroupExists(true);
      setGroup(data.group);
      setMessages([]);
      firstMessageLoadRef.current = true;
      setShowChat(true);
    } catch (createError) {
      // If another student created the group at the same time,
      // refresh state so the Join Group button appears without a stale error.
      try {
        const latestGroup = await loadGroup();
        setError(
          latestGroup.exists
            ? ''
            : createError.message
        );
      } catch {
        setError(createError.message);
      }
    } finally {
      setCreating(false);
    }
  }

  async function joinGroup() {
    if (!group) return;

    setJoining(true);
    setError('');

    try {
      const res = await fetch(
        `${API}/course-groups/${group.id}/join`,
        { method: 'POST' }
      );

      await readResponse(res);

      const updatedGroup = await loadGroup();

      if (updatedGroup.exists && updatedGroup.group?.is_member) {
        setShowChat(true);
        firstMessageLoadRef.current = true;
        shouldScrollRef.current = true;
      }
    } catch (joinError) {
      setError(joinError.message);
    } finally {
      setJoining(false);
    }
  }

  async function uploadChatFile(file, text = '', type = 'file') {
    if (!group?.id) {
      throw new Error('The course group is not available.');
    }

    if (file.size > MAX_FILE_SIZE) {
      throw new Error('File size cannot exceed 25 MB.');
    }

    const form = new FormData();

    form.append('file', file);
    form.append('content', text);
    form.append('message_type', type);

    const res = await fetch(
      `${API}/course-groups/${group.id}/attachments`,
      {
        method: 'POST',
        body: form,
      }
    );

    await readResponse(res);

    setAttachment(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    shouldScrollRef.current = true;
    await loadMessages(group.id, true);
  }

  async function sendMessage(event) {
    event.preventDefault();

    if (
      sending ||
      (!message.trim() && !selectedMaterial && !attachment)
    ) {
      return;
    }

    setSending(true);
    setError('');

    try {
      if (attachment) {
        await uploadChatFile(
          attachment,
          message.trim(),
          'file'
        );

        setMessage('');
        setSelectedMaterial('');
        return;
      }

      const res = await fetch(
        `${API}/course-groups/${group.id}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            content: message.trim(),
            material_id: selectedMaterial || null,
          }),
        }
      );

      await readResponse(res);

      setMessage('');
      setSelectedMaterial('');

      shouldScrollRef.current = true;
      await loadMessages(group.id, true);
    } catch (sendError) {
      setError(sendError.message);
    } finally {
      setSending(false);
    }
  }

  function stopMicrophoneTracks() {
    streamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });

    streamRef.current = null;
  }

  async function startRecording() {
    if (recording || sending) return;

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof window.MediaRecorder === 'undefined'
    ) {
      setError(
        'Voice recording is not supported here. Use the latest Chrome browser on localhost or a secure HTTPS connection.'
      );
      return;
    }

    let stream;

    try {
      setError('');

      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      streamRef.current = stream;
      chunksRef.current = [];

      const supportedMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/ogg;codecs=opus',
        'audio/webm',
        'audio/mp4',
      ];

      const selectedMimeType = supportedMimeTypes.find((type) =>
        window.MediaRecorder.isTypeSupported?.(type)
      );

      const recorder = selectedMimeType
        ? new MediaRecorder(stream, { mimeType: selectedMimeType })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setError('A recording error occurred. Please try again.');
        setRecording(false);

        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }

        stopMicrophoneTracks();
      };

      recorder.onstop = async () => {
        const actualMimeType =
          recorder.mimeType ||
          chunksRef.current.find((chunk) => chunk.type)?.type ||
          'audio/webm';

        const blob = new Blob(chunksRef.current, {
          type: actualMimeType,
        });

        chunksRef.current = [];
        stopMicrophoneTracks();

        if (!blob.size) {
          setError('The recording was empty. Please record again.');
          return;
        }

        const extension = actualMimeType.includes('ogg')
          ? 'ogg'
          : actualMimeType.includes('mp4')
            ? 'm4a'
            : 'webm';

        const audioFile = new File(
          [blob],
          `voice-message-${Date.now()}.${extension}`,
          { type: actualMimeType }
        );

        setSending(true);
        setError('');

        try {
          await uploadChatFile(audioFile, '', 'voice');
        } catch (uploadError) {
          setError(uploadError.message);
        } finally {
          setSending(false);
        }
      };

      recorder.start(250);

      setRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime((previousTime) => {
          const nextTime = previousTime + 1;

          if (nextTime >= MAX_RECORDING_SECONDS) {
            if (recorderRef.current?.state === 'recording') {
              recorderRef.current.stop();
            }

            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }

            setRecording(false);
            return MAX_RECORDING_SECONDS;
          }

          return nextTime;
        });
      }, 1000);
    } catch (recordError) {
      stopMicrophoneTracks();

      setError(
        recordError.name === 'NotAllowedError'
          ? 'Microphone access was blocked. Allow microphone permission in your browser and try again.'
          : recordError.name === 'NotFoundError'
            ? 'No microphone was found on this device.'
            : `Could not start recording: ${recordError.message}`
      );
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setRecording(false);

    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
    } else {
      stopMicrophoneTracks();
    }
  }

  async function deleteMessage(msg) {
    if (!msg?.is_mine || deletingMessage === msg.id) return;

    const confirmed = window.confirm('Delete this message?');
    if (!confirmed) {
      setOpenMessageMenu(null);
      return;
    }

    setDeletingMessage(msg.id);
    setError('');

    try {
      const res = await fetch(
        `${API}/course-groups/${group.id}/messages/${msg.id}`,
        { method: 'DELETE' }
      );
      await readResponse(res);
      setMessages((current) => current.filter((item) => item.id !== msg.id));
      setOpenMessageMenu(null);
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setDeletingMessage(null);
    }
  }

  function attachmentUrl(msg) {
    return `${API}/course-groups/${group.id}/messages/${msg.id}/file`;
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (file.size > MAX_FILE_SIZE) {
      setError('File size cannot exceed 25 MB.');
      event.target.value = '';
      return;
    }

    setError('');
    setAttachment(file);
  }

  if (loading) {
    return (
      <section className="course-group-chat">
        <p className="cg-loading">Loading course group...</p>
      </section>
    );
  }

  return (
    <section className="course-group-chat">
      <div className="cg-heading">
        <span className="cg-heading-icon">✦</span>
        <div>
          <h3>Course Group Chat</h3>
          <small>Discuss, share notes and study together</small>
        </div>
      </div>

      {error && (
        <div className="cg-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* Compact course group status card */}
      {!groupExists && (
        <div className="cg-gate cg-gate-compact">
          <div className="cg-gate-icon cg-gate-icon-compact">✦</div>
          <div className="cg-gate-copy">
            <h4>{course.code} Group</h4>
            <p>No group has been created for this course yet. Create one for classmates to join.</p>
          </div>
          <button
            type="button"
            onClick={createGroup}
            disabled={creating}
          >
            {creating ? 'Creating...' : 'Create Group'}
          </button>
        </div>
      )}

      {groupExists && !group?.is_member && (
        <div className="cg-gate cg-gate-compact">
          <div className="cg-gate-icon cg-gate-icon-compact">👥</div>
          <div className="cg-gate-copy">
            <h4>{course.code} Group</h4>
            <p>{group?.member_count || 0} member(s) · This group already exists. Join to chat and share course materials.</p>
          </div>
          <button
            type="button"
            onClick={joinGroup}
            disabled={joining}
          >
            {joining ? 'Joining...' : 'Join Group'}
          </button>
        </div>
      )}

      {groupExists && group?.is_member && !showChat && (
        <div className="cg-gate cg-gate-compact">
          <div className="cg-gate-icon cg-gate-icon-compact">💬</div>
          <div className="cg-gate-copy">
            <h4>You joined the {course.code} Group</h4>
            <p>Chat with members and share notes, photos, files, and voice messages.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              firstMessageLoadRef.current = true;
              shouldScrollRef.current = true;
              setShowChat(true);
            }}
          >
            Open Chat
          </button>
        </div>
      )}

      {groupExists && group?.is_member && showChat && (
        <div className="cg-window">
          <header className="cg-chat-header">
            <div className="cg-group-avatar">
              {course.code?.slice(0, 2) || 'UC'}
            </div>

            <div className="cg-group-title">
              <strong>{course.code} Group</strong>
              <small>
                {group.member_count || 0} member(s) · Course discussion
              </small>
            </div>

            <span className="cg-online-dot" title="Group chat" />
          </header>

          <div className="cg-messages" ref={messagesContainerRef}>
            {messages.length === 0 && (
              <div className="cg-empty">
                <span>👋</span>
                <strong>No messages yet</strong>
                <p>
                  Send a message or upload a course note to get started.
                </p>
              </div>
            )}

            {messages.map((msg) => (
              <article
                className={`cg-message ${
                  msg.message_type === 'system'
                    ? 'cg-system-message'
                    : msg.is_mine
                      ? 'cg-my-message'
                      : 'cg-other-message'
                }`}
                key={msg.id}
              >
                {msg.message_type !== 'system' && (
                  <strong className="cg-sender">
                    {msg.is_mine ? 'You' : (msg.sender_name || 'Student')}
                  </strong>
                )}

                {msg.is_mine && msg.message_type !== 'system' && (
                  <div className="cg-message-actions">
                    <button
                      type="button"
                      className="cg-message-menu-button"
                      aria-label="Message options"
                      title="Message options"
                      onClick={() => setOpenMessageMenu((current) => current === msg.id ? null : msg.id)}
                      disabled={deletingMessage === msg.id}
                    >
                      ⋮
                    </button>
                    {openMessageMenu === msg.id && (
                      <div className="cg-message-menu">
                        <button
                          type="button"
                          onClick={() => deleteMessage(msg)}
                          disabled={deletingMessage === msg.id}
                        >
                          {deletingMessage === msg.id ? 'Deleting...' : 'Delete'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {msg.content && (
                  <p className="cg-message-text">{msg.content}</p>
                )}

                {msg.material_id && (
                  <a
                    className="cg-attachment-card"
                    href={`${API}/materials/${msg.material_id}/file`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <span className="cg-file-icon">📄</span>

                    <span>
                      <b>
                        {msg.material_title ||
                          msg.material_file_name ||
                          'Course note'}
                      </b>
                      <small>Course note · Open original file</small>
                    </span>

                    <span className="cg-download">↗</span>
                  </a>
                )}

                {msg.attachment_stored_name &&
                  (isAudio(msg) ? (
                    <div className="cg-audio-card">
                      <span className="cg-audio-icon">🎙</span>
                      <audio
                        controls
                        preload="metadata"
                        controlsList="nodownload"
                        src={attachmentUrl(msg)}
                      >
                        Your browser does not support audio playback.
                      </audio>
                    </div>
                  ) : isImage(msg) ? (
                    <a
                      className="cg-image-link"
                      href={attachmentUrl(msg)}
                      target="_blank"
                      rel="noreferrer"
                      title="Open image in a new tab"
                    >
                      <img
                        className="cg-image-preview"
                        src={attachmentUrl(msg)}
                        alt={msg.attachment_name || 'Shared image'}
                        loading="lazy"
                      />
                    </a>
                  ) : (
                    <a
                      className="cg-attachment-card"
                      href={attachmentUrl(msg)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span className="cg-file-icon">
                        {getAttachmentIcon(msg)}
                      </span>

                      <span>
                        <b>{msg.attachment_name || 'Shared file'}</b>
                        <small>
                          {msg.attachment_mime_type || 'Attachment'} · Open file
                        </small>
                      </span>

                      <span className="cg-download">↗</span>
                    </a>
                  ))}

                <time>{formatTime(msg.created_at)}</time>
              </article>
            ))}
          </div>

          <form className="cg-composer" onSubmit={sendMessage}>
            <select
              className="cg-note-select"
              value={selectedMaterial}
              onChange={(event) =>
                setSelectedMaterial(event.target.value)
              }
              disabled={sending}
            >
              <option value="">
                Share an existing course note (optional)
              </option>

              {notes.map((note) => (
                <option key={note.id} value={note.id}>
                  {note.title}
                </option>
              ))}
            </select>

            {attachment && (
              <div className="cg-selected-file">
                <span>📎 {attachment.name}</span>

                <button
                  type="button"
                  onClick={() => {
                    setAttachment(null);

                    if (fileInputRef.current) {
                      fileInputRef.current.value = '';
                    }
                  }}
                >
                  Remove
                </button>
              </div>
            )}

            <div className="cg-compose-row">
              <button
                className="cg-icon-button"
                type="button"
                title="Attach photo or file"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending || recording}
              >
                ＋
              </button>

              <input
                ref={fileInputRef}
                className="cg-file-input"
                type="file"
                accept="image/*,.pdf,.doc,.docx,.ppt,.pptx,.txt,.xlsx,.xls,.zip"
                onChange={handleFileChange}
              />

              <input
                className="cg-text-input"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Type a message..."
                maxLength={5000}
                disabled={sending || recording}
              />

              {recording ? (
                <button
                  className="cg-record-button recording"
                  type="button"
                  onClick={stopRecording}
                  title="Stop recording and send"
                >
                  ■ {formatRecordingTime(recordingTime)}
                </button>
              ) : (
                <button
                  className="cg-icon-button"
                  type="button"
                  title="Record voice message"
                  onClick={startRecording}
                  disabled={sending}
                >
                  🎙
                </button>
              )}

              <button
                className="cg-send-button"
                type="submit"
                disabled={
                  sending ||
                  recording ||
                  (!message.trim() && !selectedMaterial && !attachment)
                }
                title="Send message"
              >
                {sending ? '...' : '➤'}
              </button>
            </div>

            <small className="cg-hint">
              Send a message, share an existing note, attach a photo or
              file, or record a voice message. Maximum file size: 25 MB.
              Voice recordings are limited to 3 minutes.
            </small>
          </form>

          <button
            className="cg-back-button"
            type="button"
            onClick={() => setShowChat(false)}
          >
            ← Back to group
          </button>
        </div>
      )}
    </section>
  );
}