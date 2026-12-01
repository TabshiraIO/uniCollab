import React, { useEffect, useState } from 'react';

const NAV_ITEMS = [
  'Dashboard',
  'Library',
  'PDF Workspace',
  'Exam Mode',
  'Editor',
  'Groups',
  'Public Space'
];

const MY_GROUPS = [
  { id: 1, name: 'CSE327 Study Group', role: 'Admin', members: '5 members' },
  { id: 2, name: 'Project Team', role: 'Member', members: '3 members' }
];

const RECENT_MATERIALS = [
  {
    id: 1,
    title: 'Lecture 5 Notes',
    course: 'CSE327',
    page: 14,
    heading: 'Breadth-First Search',
    summary: 'BFS explores a graph level by level. It uses a queue and visits every vertex once.',
    highlights: 5
  },
  {
    id: 2,
    title: 'Past Paper 2025',
    course: 'CSE327',
    page: 21,
    heading: "Dijkstra's Algorithm",
    summary: 'Finds shortest paths from a source vertex in graphs with non-negative edge weights.',
    highlights: 3
  }
];

const SUGGESTED_PARTNERS = [
  { id: 1, name: 'Student A', detail: 'Same course • 14 highlights' },
  { id: 2, name: 'Student B', detail: 'Same topic • 21 upvotes' }
];

export default function App() {
  const [activeNav, setActiveNav] = useState('Dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [connectedIds, setConnectedIds] = useState([]);

  // Feature 1: Exam Mode state
  const [prompt, setPrompt] = useState('I have a CSE327 exam');
  const [days, setDays] = useState(3);
  const [examData, setExamData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // PDF & Image Upload state
  const [materials, setMaterials] = useState([]);
  const [uploadCourse, setUploadCourse] = useState('CSE327');
  const [uploaderName, setUploaderName] = useState('Group Member');
  const [uploadTitle, setUploadTitle] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');

  // PDF Workspace state
  const [selectedTopic, setSelectedTopic] = useState(null);

  const loadMaterials = async () => {
    try {
      const res = await fetch('http://localhost:5000/api/materials');
      if (res.ok) {
        const list = await res.json();
        setMaterials(list);
      }
    } catch {
      // Ignore when backend is not running yet
    }
  };

  useEffect(() => {
    loadMaterials();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      setUploadStatus('Please choose a PDF or image file first.');
      return;
    }

    setUploading(true);
    setUploadStatus('Uploading file and extracting study topics...');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('courseCode', uploadCourse);
      formData.append('uploadedBy', uploaderName);
      formData.append('title', uploadTitle || selectedFile.name);

      const res = await fetch('http://localhost:5000/api/materials/upload', {
        method: 'POST',
        body: formData
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || 'Upload failed.');

      setUploadStatus(`Uploaded "${result.material.title}" for ${result.material.courseCode}.`);
      setUploadTitle('');
      setSelectedFile(null);
      await loadMaterials();
    } catch (err) {
      setUploadStatus(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handlePrepare = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('http://localhost:5000/api/exam-mode/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, days: Number(days) || 3 })
      });
      if (!res.ok) throw new Error('Backend did not respond.');
      const result = await res.json();
      setExamData(result);
      setActiveNav('Exam Mode');
    } catch {
      setError('Make sure the backend server is running on http://localhost:5000.');
    } finally {
      setLoading(false);
    }
  };

  const toggleConnect = (id) => {
    setConnectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openTopic = (topic) => {
    setSelectedTopic(topic);
    setActiveNav('PDF Workspace');
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: 'sans-serif', background: '#f8fafc', color: '#0f172a' }}>
      {/* Left Sidebar */}
      <aside style={{ width: '210px', background: '#ffffff', borderRight: '1px solid #e2e8f0', padding: '20px 12px' }}>
        <div style={{ fontWeight: '700', fontSize: '18px', color: '#3730a3', padding: '0 10px 20px' }}>
          UniCollab
        </div>
        {NAV_ITEMS.map((item) => {
          const isActive = activeNav === item;
          return (
            <button
              key={item}
              onClick={() => setActiveNav(item)}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '10px 12px',
                marginBottom: '4px',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: isActive ? '600' : '400',
                background: isActive ? '#eef2ff' : 'transparent',
                color: isActive ? '#3730a3' : '#334155'
              }}
            >
              {item}
            </button>
          );
        })}
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, padding: '24px 32px', maxWidth: '1100px' }}>
        {/* Top Search Bar */}
        <div style={{ marginBottom: '24px' }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search courses, materials, people"
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '9px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#ffffff'
            }}
          />
        </div>

        {/* DASHBOARD LANDING PAGE */}
        {activeNav === 'Dashboard' && (
          <div>
            <h1 style={{ margin: '0 0 4px', fontSize: '24px' }}>Welcome back, Student</h1>
            <p style={{ margin: '0 0 20px', color: '#64748b' }}>Here is your study space today</p>

            {/* Exam Coming Up Banner */}
            <div
              style={{
                background: '#312e81',
                color: '#ffffff',
                padding: '20px 24px',
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '16px',
                marginBottom: '24px'
              }}
            >
              <div>
                <div style={{ fontWeight: '700', fontSize: '17px' }}>Exam coming up: CSE327</div>
                <div style={{ fontSize: '14px', opacity: 0.9, marginTop: '4px' }}>
                  Get ranked topics, practice questions and a revision plan from your materials.
                </div>
              </div>
              <button
                onClick={() => setActiveNav('Exam Mode')}
                style={{
                  background: '#ffffff',
                  color: '#312e81',
                  border: 'none',
                  padding: '10px 16px',
                  borderRadius: '8px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                Open Exam Mode
              </button>
            </div>

            {/* 3-Column Dashboard Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '20px' }}>
              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '18px' }}>
                <h2 style={{ fontSize: '15px', marginTop: 0 }}>My groups</h2>
                {MY_GROUPS.map((g) => (
                  <div key={g.id} style={{ padding: '10px 0', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ fontWeight: '600', fontSize: '14px' }}>{g.name}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      {g.role} • {g.members}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '18px' }}>
                <h2 style={{ fontSize: '15px', marginTop: 0 }}>Recent materials</h2>
                {RECENT_MATERIALS.map((m) => (
                  <div
                    key={m.id}
                    style={{
                      padding: '10px 0',
                      borderBottom: '1px solid #f1f5f9',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: '600', fontSize: '14px' }}>{m.title}</div>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        {m.course} • p.{m.page}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        openTopic({
                          title: m.heading,
                          summary: m.summary,
                          pageNumber: m.page,
                          sourceTag: `Highlighted by ${m.highlights} classmates`
                        })
                      }
                      style={{ padding: '4px 10px', fontSize: '12px', cursor: 'pointer' }}
                    >
                      Open
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '18px' }}>
                <h2 style={{ fontSize: '15px', marginTop: 0 }}>Suggested study partners</h2>
                {SUGGESTED_PARTNERS.map((p) => {
                  const connected = connectedIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      style={{
                        padding: '10px 0',
                        borderBottom: '1px solid #f1f5f9',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: '600', fontSize: '14px' }}>{p.name}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{p.detail}</div>
                      </div>
                      <button
                        onClick={() => toggleConnect(p.id)}
                        style={{ padding: '4px 10px', fontSize: '12px', cursor: 'pointer' }}
                      >
                        {connected ? 'Connected' : 'Connect'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* EXAM MODE */}
        {activeNav === 'Exam Mode' && (
          <div>
            <h1 style={{ margin: '0 0 4px' }}>Exam Mode</h1>
            <p style={{ color: '#64748b', margin: '0 0 18px' }}>
              Built from uploaded PDFs, images, and shared course materials
            </p>

            <form
              onSubmit={handleUpload}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '18px',
                marginBottom: '20px'
              }}
            >
              <h2 style={{ fontSize: '16px', marginTop: 0 }}>Upload Course PDF or Image</h2>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 2fr', gap: '10px', marginBottom: '12px' }}>
                <input
                  type="text"
                  value={uploadCourse}
                  onChange={(e) => setUploadCourse(e.target.value)}
                  placeholder="Course (e.g. CSE327)"
                  style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
                <input
                  type="text"
                  value={uploaderName}
                  onChange={(e) => setUploaderName(e.target.value)}
                  placeholder="Uploaded by (e.g. Group Member)"
                  style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Material title (optional)"
                  style={{ padding: '8px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
                <button
                  type="submit"
                  disabled={uploading}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    background: '#0f766e',
                    color: '#fff',
                    border: 'none',
                    cursor: 'pointer'
                  }}
                >
                  {uploading ? 'Uploading...' : 'Upload & Extract'}
                </button>
              </div>
              {uploadStatus && <p style={{ margin: '10px 0 0', fontSize: '14px', color: '#0f172a' }}>{uploadStatus}</p>}
            </form>

            <form onSubmit={handlePrepare} style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="I have a CSE327 exam"
                style={{ flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
              <input
                type="number"
                min="1"
                max="14"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                style={{ width: '75px', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
              />
              <button
                type="submit"
                disabled={loading}
                style={{
                  padding: '10px 20px',
                  borderRadius: '8px',
                  background: '#3730a3',
                  color: '#fff',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                {loading ? 'Preparing...' : 'Prepare me'}
              </button>
            </form>

            {error && <p style={{ color: 'red' }}>{error}</p>}

            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '16px',
                marginBottom: '20px'
              }}
            >
              <strong>Available Materials ({materials.length}):</strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: '20px' }}>
                {materials.map((m) => (
                  <li key={m.id} style={{ marginBottom: '4px', fontSize: '14px' }}>
                    <strong>[{m.courseCode}]</strong> {m.title} — <em>{m.uploadedBy}</em>
                  </li>
                ))}
              </ul>
            </div>

            {examData && (
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '20px' }}>
                <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '20px' }}>
                  <h2>Important Topics ({examData.courseCode})</h2>
                  {examData.importantTopics.map((t) => (
                    <div key={t.rank} style={{ marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid #f1f5f9' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong>#{t.rank} {t.title}</strong>
                        <button onClick={() => openTopic(t)} style={{ padding: '5px 12px', cursor: 'pointer' }}>
                          Open p.{t.pageNumber}
                        </button>
                      </div>
                      <p style={{ margin: '6px 0', color: '#475569' }}>{t.summary}</p>
                      <small style={{ color: '#4f46e5' }}>
                        {t.sourceTag} ({t.importancePercent}% priority)
                      </small>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '20px' }}>
                    <h2>Practice Questions</h2>
                    <ol>
                      {examData.practiceQuestions.map((q, i) => (
                        <li key={i} style={{ marginBottom: '8px' }}>{q.question}</li>
                      ))}
                    </ol>
                  </div>

                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '20px' }}>
                    <h2>Revision Plan</h2>
                    {examData.revisionPlan.map((r, i) => (
                      <p key={i}>
                        <strong>{r.day}:</strong> {r.focus}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PDF WORKSPACE */}
        {activeNav === 'PDF Workspace' && (
          <div>
            <button onClick={() => setActiveNav('Exam Mode')} style={{ padding: '7px 14px', marginBottom: '16px', cursor: 'pointer' }}>
              ← Back to Exam Mode
            </button>
            <h1>{selectedTopic ? `${selectedTopic.title} (p.${selectedTopic.pageNumber})` : 'PDF Workspace'}</h1>
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '20px' }}>
              <p style={{ background: '#fef08a', padding: '12px', borderRadius: '6px', lineHeight: 1.7 }}>
                {selectedTopic ? selectedTopic.summary : 'Select a topic from Exam Mode first.'}
              </p>
            </div>
          </div>
        )}

        {/* PLACEHOLDER SCREENS */}
        {!['Dashboard', 'Exam Mode', 'PDF Workspace'].includes(activeNav) && (
          <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '24px' }}>
            <h1 style={{ marginTop: 0 }}>{activeNav}</h1>
            <p style={{ color: '#64748b' }}>Placeholder section for {activeNav}.</p>
          </div>
        )}
      </main>
    </div>
  );
}