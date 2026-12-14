import { useEffect, useState } from 'react';
import '../components/notes/Notes.css';
import CourseGroupChat from './CourseGroupChat';

const API = '/api';

function CourseCard({ course, onChanged }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState([]);
  const [selectedNote, setSelectedNote] = useState(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [files, setFiles] = useState([]);
  const [fileKey, setFileKey] = useState(0);
  const [uploading, setUploading] = useState(false);

  const [editingCourse, setEditingCourse] = useState(false);
  const [editCode, setEditCode] = useState(course.code);
  const [editCourseTitle, setEditCourseTitle] = useState(course.title);

  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editNoteTitle, setEditNoteTitle] = useState('');

  async function loadNotes() {
    const res = await fetch(`${API}/courses/${course.id}/materials`);
    if (!res.ok) throw new Error('Could not load notes');
    setNotes(await res.json());
  }

  useEffect(() => {
    loadNotes().catch((error) => console.error(error));
  }, [course.id]);

  async function uploadNotes() {
    if (files.length === 0) return alert('Choose a file first');

    setUploading(true);

    try {
      for (const f of files) {
        const fd = new FormData();
        fd.append('file', f);

        if (files.length === 1) {
          fd.append('title', noteTitle.trim());
        }

        const res = await fetch(`${API}/courses/${course.id}/materials`, {
          method: 'POST',
          body: fd,
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          alert(`${f.name}: ${err.error || 'Upload failed'}`);
        }
      }

      setFiles([]);
      setFileKey((k) => k + 1);
      setNoteTitle('');
      await loadNotes();
    } catch (error) {
      alert(error.message);
    } finally {
      setUploading(false);
    }
  }

  function startEditCourse() {
    setEditCode(course.code);
    setEditCourseTitle(course.title);
    setEditingCourse(true);
  }

  async function saveCourse() {
    if (!editCode.trim() || !editCourseTitle.trim()) {
      return alert('Please write both code and title');
    }

    const res = await fetch(`${API}/courses/${course.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: editCode.trim(),
        title: editCourseTitle.trim(),
      }),
    });

    if (!res.ok) return alert('Could not update course');

    setEditingCourse(false);
    onChanged();
  }

  async function deleteCourse() {
    const msg =
      `Delete course "${course.code}" and all its ${notes.length} note(s)? ` +
      'This cannot be undone.';

    if (!window.confirm(msg)) return;

    const res = await fetch(`${API}/courses/${course.id}`, {
      method: 'DELETE',
    });

    if (!res.ok) return alert('Could not delete course');

    onChanged();
  }

  function startEditNote(note) {
    setEditingNoteId(note.id);
    setEditNoteTitle(note.title);
  }

  async function saveNote(note) {
    if (!editNoteTitle.trim()) {
      return alert('Title cannot be empty');
    }

    const res = await fetch(`${API}/materials/${note.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: editNoteTitle.trim() }),
    });

    if (!res.ok) return alert('Could not update note');

    const updated = await res.json();

    setSelectedNote((prev) =>
      prev && prev.id === updated.id
        ? { ...prev, title: updated.title }
        : prev
    );

    setEditingNoteId(null);
    loadNotes();
  }

  async function deleteNote(note) {
    if (!window.confirm(`Delete "${note.title}"? This cannot be undone.`)) {
      return;
    }

    const res = await fetch(`${API}/materials/${note.id}`, {
      method: 'DELETE',
    });

    if (!res.ok) return alert('Could not delete note');

    if (selectedNote && selectedNote.id === note.id) {
      setSelectedNote(null);
    }

    loadNotes();
  }

  function renderViewer() {
    if (!selectedNote) return null;

    const url = `${API}/materials/${selectedNote.id}/file`;
    const isPdf = selectedNote.mime_type === 'application/pdf';
    const isImage = selectedNote.mime_type.startsWith('image/');

    return (
      <div className="viewer">
        <div className="viewer-head">
          <h4>{selectedNote.title}</h4>

          <button
            className="small-btn"
            onClick={() => setSelectedNote(null)}
          >
            Close
          </button>
        </div>

        {isPdf && <iframe src={url} title={selectedNote.title} />}

        {isImage && <img src={url} alt={selectedNote.title} />}

        {!isPdf && !isImage && (
          <p>
            This file type cannot be previewed in the browser.{' '}
            <a href={url} target="_blank" rel="noreferrer">
              Click here to download {selectedNote.original_name}
            </a>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="card course-card">
      <div className="course-head" onClick={() => setOpen(!open)}>
        {editingCourse ? (
          <div
            className="course-edit"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="text"
              value={editCode}
              onChange={(e) => setEditCode(e.target.value)}
              placeholder="Code"
            />

            <input
              type="text"
              value={editCourseTitle}
              onChange={(e) => setEditCourseTitle(e.target.value)}
              placeholder="Title"
            />

            <button onClick={saveCourse}>Save</button>

            <button
              className="small-btn"
              onClick={() => setEditingCourse(false)}
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <div>
              <div className="course-name">
                {course.code} - {course.title}
              </div>

              <small className="muted">
                {notes.length} {notes.length === 1 ? 'note' : 'notes'}
              </small>
            </div>

            <div className="head-actions">
              <button
                className="edit-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  startEditCourse();
                }}
              >
                Edit
              </button>

              <button
                className="delete-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteCourse();
                }}
              >
                Delete
              </button>

              <span className="arrow">{open ? '▾' : '▸'}</span>
            </div>
          </>
        )}
      </div>

      {open && (
        <div className="course-body">
          <h3>Course Notes</h3>

          {notes.length === 0 && (
            <p className="muted">No notes in this course yet</p>
          )}

          {notes.map((n) => (
            <div
              key={n.id}
              className={
                'note' +
                (selectedNote && selectedNote.id === n.id
                  ? ' selected'
                  : '')
              }
              onClick={() =>
                editingNoteId !== n.id && setSelectedNote(n)
              }
            >
              {editingNoteId === n.id ? (
                <div
                  className="note-edit"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    value={editNoteTitle}
                    onChange={(e) => setEditNoteTitle(e.target.value)}
                  />

                  <button onClick={() => saveNote(n)}>Save</button>

                  <button
                    className="small-btn"
                    onClick={() => setEditingNoteId(null)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <div className="note-info">
                    <div>{n.title}</div>
                    <small>{n.original_name}</small>
                  </div>

                  <div className="note-actions">
                    <button
                      className="edit-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        startEditNote(n);
                      }}
                    >
                      Edit
                    </button>

                    <button
                      className="delete-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteNote(n);
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

          {renderViewer()}

          <div className="upload-row">
            <input
              type="text"
              placeholder="Note title (optional, for one file)"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
            />

            <input
              key={fileKey}
              type="file"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files))}
            />

            <button onClick={uploadNotes} disabled={uploading}>
              {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </div>

          <p className="muted hint">
            PDF, image, Word, PowerPoint or text file.
          </p>

          {/* Course Group Chat */}
          <CourseGroupChat
            course={course}
            notes={notes}
          />
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const [courses, setCourses] = useState([]);
  const [code, setCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');

  async function loadCourses() {
    const res = await fetch(`${API}/courses`);
    setCourses(await res.json());
  }

  useEffect(() => {
    loadCourses().catch((error) => console.error(error));
  }, []);

  async function addCourse() {
    if (!code.trim() || !courseTitle.trim()) {
      return alert('Please write both code and title');
    }

    const res = await fetch(`${API}/courses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: code.trim(),
        title: courseTitle.trim(),
      }),
    });

    if (!res.ok) return alert('Could not add course');

    setCode('');
    setCourseTitle('');
    loadCourses();
  }

  return (
    <div className="dashboard">
      <h1>Course Notes</h1>

      <div className="card">
        <h3>Add a course</h3>

        <input
          type="text"
          placeholder="Code (CSE327)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />

        <input
          type="text"
          placeholder="Title (Software Engineering)"
          value={courseTitle}
          onChange={(e) => setCourseTitle(e.target.value)}
        />

        <button onClick={addCourse}>Add course</button>
      </div>

      <h2 className="section-title">My courses</h2>

      {courses.length === 0 && (
        <p className="muted">No course yet. Add one above.</p>
      )}

      {courses.map((c) => (
        <CourseCard
          key={c.id}
          course={c}
          onChanged={loadCourses}
        />
      ))}
    </div>
  );
}
