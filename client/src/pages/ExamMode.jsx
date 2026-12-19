import { useState, useRef, useEffect } from 'react';
import { generateQuestions, gradeAnswers } from '../api/exam';
import './ExamMode.css';

// PDF, slides, Word, or a picture
const ACCEPT = '.pdf,.pptx,.docx,.png,.jpg,.jpeg,.webp';

const STORAGE_KEY = 'exam-sets'; // old question sets are kept in this browser
const MAX_SETS = 30; // the oldest sets are dropped after this many

const WRITTEN_TYPES = ['short', 'long', 'code'];
const TYPE_LABEL = {
  mcq: 'MCQ',
  truefalse: 'True / False',
  short: 'Short answer',
  long: 'Long answer',
  code: 'Code',
};

function isWritten(question) {
  return WRITTEN_TYPES.includes(question.type);
}

// a "note" is a plain text reply from the AI, it is not a question
function isNote(question) {
  return question.type === 'note';
}

function countQuestions(set) {
  return set.questions.filter((q) => !isNote(q)).length;
}

// total marks of one set
function scoreOf(set) {
  let score = 0;
  set.questions.forEach((q, i) => {
    if (isNote(q)) return;
    if (isWritten(q)) {
      score += set.results[i] ? set.results[i].score : 0;
    } else if (set.answers[i] === q.answerIndex) {
      score += 1;
    }
  });
  return Math.round(score * 10) / 10;
}

// numbers for the questions of one set: 1, 2, 3 ... (notes get no number)
function numberQuestions(set) {
  let n = 0;
  return set.questions.map((q) => (isNote(q) ? null : ++n));
}

function loadSets() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch (readError) {
    return [];
  }
}

function saveSets(sets) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sets));
  } catch (writeError) {
    // storage full or blocked: the page still works, the sets are just not kept
  }
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ExamMode() {
  const [sets, setSets] = useState(loadSets); // newest first
  const [activeId, setActiveId] = useState(() => {
    const saved = loadSets();
    return saved.length ? saved[0].id : null;
  });
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(''); // small preview when the file is a picture
  const [text, setText] = useState('');
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState('');
  const [gradeError, setGradeError] = useState('');

  const fileRef = useRef(null);
  const resultsRef = useRef(null);
  const scrollNext = useRef(false);

  const active = sets.find((s) => s.id === activeId) || null;

  // keep the sets in the browser
  useEffect(() => {
    saveSets(sets);
  }, [sets]);

  // make a preview for a picture, and clean it up when the file changes
  useEffect(() => {
    if (file && file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreview('');
    return undefined;
  }, [file]);

  // after a new set is made or an old one is opened, scroll to the questions
  useEffect(() => {
    if (scrollNext.current && resultsRef.current) {
      resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    scrollNext.current = false;
  }, [activeId]);

  function updateSet(id, patch) {
    setSets((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

async function handleMake(mode = 'questions') {
  const input = mode === 'notes'
    ? 'Prepare detailed study notes, summaries and explanations with examples. Do not generate practice questions. Topic: ' + text.trim()
    : text.trim();
    if (busy) return;

    if (!file && input.length < 20) {
      setError('Choose a file or picture, or write at least 20 characters (a sample question or a topic).');
      return;
    }

    // every question made before, so the AI does not repeat any of them
    const previousQuestions = sets.flatMap((s) =>
      s.questions.filter((q) => !isNote(q)).map((q) => q.question)
    );

    setBusy(true);
    setError('');
    setGradeError('');

    try {
      const data = await generateQuestions(file, count, input, previousQuestions);
      const newSet = {
        id: Date.now(),
        createdAt: Date.now(),
        fileName: file ? file.name : '',
        instruction: input,
        questions: data.questions,
        answers: {},
        written: {},
        revealed: {},
        results: {},
        submitted: false,
      };
      scrollNext.current = true;
      setSets((prev) => [newSet, ...prev].slice(0, MAX_SETS));
      setActiveId(newSet.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleKeyDown(e) {
    // Ctrl + Enter also sends
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault();
      handleMake();
    }
  }

  // Ctrl + V with a picture (for example a screenshot) attaches it. Normal text paste works as usual.
  function handlePaste(e) {
    const items = Array.from(e.clipboardData ? e.clipboardData.items : []);
    const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
    if (!imageItem) return;

    const pasted = imageItem.getAsFile();
    if (pasted) {
      e.preventDefault();
      setFile(pasted);
    }
  }

  function openSet(id) {
    setGradeError('');
    if (id === activeId) {
      if (resultsRef.current) resultsRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    scrollNext.current = true;
    setActiveId(id);
  }

  function deleteSet(id) {
    if (!window.confirm('Delete this question set?')) return;
    setSets((prev) => prev.filter((s) => s.id !== id));
    if (id === activeId) setActiveId(null);
  }

  function chooseOption(current, qi, oi) {
    if (current.submitted || current.revealed[qi]) return;
    updateSet(current.id, { answers: { ...current.answers, [qi]: oi } });
  }

  function writeAnswer(current, qi, value) {
    if (current.submitted || current.revealed[qi]) return;
    updateSet(current.id, { written: { ...current.written, [qi]: value } });
  }

  function revealAnswer(current, qi) {
    updateSet(current.id, { revealed: { ...current.revealed, [qi]: true } });
  }

  async function handleSubmit(current) {
    const items = [];
    current.questions.forEach((q, i) => {
      // questions whose answer was already shown are not marked
      if (isWritten(q) && !current.revealed[i]) {
        items.push({
          index: i,
          question: q.question,
          modelAnswer: q.answer,
          studentAnswer: current.written[i] || '',
        });
      }
    });

    if (items.length === 0) {
      updateSet(current.id, { submitted: true });
      return;
    }

    setGrading(true);
    setGradeError('');
    try {
      const data = await gradeAnswers(items);
      const map = {};
      data.results.forEach((r) => {
        map[r.index] = r;
      });
      updateSet(current.id, { results: map, submitted: true });
    } catch (err) {
      setGradeError(err.message);
    } finally {
      setGrading(false);
    }
  }

  // The class name decides the colour of an option.
  function optionClass(current, question, qi, oi, shown) {
    if (shown && oi === question.answerIndex) return 'exam-option correct';
    if (shown && current.answers[qi] === oi) return 'exam-option wrong';
    if (current.answers[qi] === oi) return 'exam-option selected';
    return 'exam-option';
  }

  function renderQuestion(current, question, qi, number) {
    if (isNote(question)) {
      return (
        <p key={qi} className="exam-note">
          {question.question}
        </p>
      );
    }

    const shown = current.submitted || current.revealed[qi];

    return (
      <section key={qi} className="exam-question">
        <p className="exam-type">{TYPE_LABEL[question.type] || 'Question'}</p>
        <h3 className="exam-qtext">
          {number}. {question.question}
        </h3>

        {!isWritten(question) &&
          question.options.map((option, oi) => (
            <button
              key={oi}
              className={optionClass(current, question, qi, oi, shown)}
              onClick={() => chooseOption(current, qi, oi)}
            >
              {option}
            </button>
          ))}

        {isWritten(question) && (
          <textarea
            className={question.type === 'code' ? 'exam-input exam-code' : 'exam-input'}
            rows={question.type === 'short' ? 3 : 7}
            value={current.written[qi] || ''}
            onChange={(e) => writeAnswer(current, qi, e.target.value)}
            readOnly={shown}
            placeholder={question.type === 'code' ? 'Write your code here...' : 'Write your answer here...'}
          />
        )}

        {!shown && (
          <button className="exam-link" onClick={() => revealAnswer(current, qi)}>
            Show answer
          </button>
        )}

        {shown && isWritten(question) && (
          <div className="exam-feedback">
            {current.results[qi] && (
              <p>
                Marks: {current.results[qi].score} / 1. {current.results[qi].feedback}
              </p>
            )}
            <p className="exam-model-title">Model answer</p>
            <pre className="exam-model">{question.answer}</pre>
          </div>
        )}

        {shown && question.explanation && <p className="exam-feedback">{question.explanation}</p>}
      </section>
    );
  }

  function renderResults(current) {
    const numbers = numberQuestions(current);
    const total = countQuestions(current);

    return (
      <section className="exam-results" ref={resultsRef}>
        <h2>Questions</h2>
        <p className="exam-muted">
          {formatTime(current.createdAt)}
          {current.fileName ? ` · ${current.fileName}` : ''} · {total} questions
        </p>
        {current.instruction && <p className="exam-muted exam-instruction">You wrote: {current.instruction}</p>}

        {current.questions.map((q, qi) => renderQuestion(current, q, qi, numbers[qi]))}

        {gradeError && <p className="exam-error">{gradeError}</p>}

        {total > 0 && !current.submitted && (
          <button className="exam-send" onClick={() => handleSubmit(current)} disabled={grading}>
            {grading ? 'Checking your answers...' : 'Submit answers'}
          </button>
        )}

        {total > 0 && current.submitted && (
          <p className="exam-score">
            Your score: {scoreOf(current)} / {total}
          </p>
        )}
      </section>
    );
  }

  return (
    <main className="exam">
      <h1>Exam Mode</h1>

      <section className="exam-form">
        <div className="exam-field">
          <p className="exam-label">File or picture (PDF, PPTX, DOCX, PNG, JPG)</p>
          <div className="exam-file-row">
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              hidden
              onChange={(e) => {
                setFile(e.target.files[0] || null);
                e.target.value = '';
              }}
            />
            <button className="exam-tool" onClick={() => fileRef.current.click()}>
              Choose file
            </button>

            {file ? (
              <span className="exam-chip">
                <span className="exam-chip-name">{file.name}</span>
                <button onClick={() => setFile(null)} aria-label="Remove file">
                  Remove
                </button>
              </span>
            ) : (
              <span className="exam-muted">No file chosen. You can also press Ctrl + V below to paste a picture.</span>
            )}
          </div>

          {preview && <img className="exam-preview" src={preview} alt="The picture you attached" />}
        </div>

        <div className="exam-field">
          <label className="exam-label" htmlFor="exam-text">
            What do you want?
          </label>
          <textarea
            id="exam-text"
            className="exam-input"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder="e.g. 5 MCQ from chapter 3, hard level. Or attach a picture of an exam paper and write: make the same type of questions, 3 of them harder."
          />
        </div>

        <div className="exam-actions">
          <label className="exam-count">
            Questions
            <select className="exam-tool" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={15}>15</option>
            </select>
          </label>

          <button
  className="exam-send"
  onClick={() => handleMake('notes')}
  disabled={busy}
>
  {busy ? 'Processing...' : 'Prepare Me'}
</button>

<button
  className="exam-send"
  onClick={() => handleMake()}
  disabled={busy}
>
  {busy ? 'Making questions...' : 'Make questions'}
</button>
        </div>

        {error && <p className="exam-error">{error}</p>}
      </section>

      {active && renderResults(active)}

      {sets.length > 0 && (
        <section className="exam-history">
          <h2>Previous question sets</h2>
          <ul>
            {sets.map((s) => (
              <li key={s.id} className={s.id === activeId ? 'active' : ''}>
                <div className="exam-history-info">
                  <span className="exam-history-title">
                    {formatTime(s.createdAt)} · {countQuestions(s)} questions
                    {s.submitted ? ` · score ${scoreOf(s)} / ${countQuestions(s)}` : ''}
                  </span>
                  <span className="exam-muted exam-history-sub">
                    {s.fileName || 'No file'}
                    {s.instruction ? ` · ${s.instruction}` : ''}
                  </span>
                </div>
                <button className="exam-tool" onClick={() => openSet(s.id)}>
                  Open
                </button>
                <button className="exam-link" onClick={() => deleteSet(s.id)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}