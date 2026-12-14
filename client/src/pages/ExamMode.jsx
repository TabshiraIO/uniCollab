
import { useState } from 'react';
import { generateQuestions } from '../api/exam';
import './ExamMode.css';

export default function ExamMode() {
  const [file, setFile] = useState(null);
  const [count, setCount] = useState(10);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({}); // { questionNumber: chosenOptionNumber }
  const [finished, setFinished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGenerate() {
    if (!file) {
      setError('Please choose a PDF or slides file first.');
      return;
    }

    setLoading(true);
    setError('');
    setQuestions([]);
    setAnswers({});
    setFinished(false);

    try {
      const data = await generateQuestions(file, count);
      setQuestions(data.questions);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function chooseOption(questionNumber, optionNumber) {
    if (finished) return; // answers are locked after submitting
    setAnswers({ ...answers, [questionNumber]: optionNumber });
  }

  // The class name decides the colour of an option.
  function optionClass(question, questionNumber, optionNumber) {
    if (finished && optionNumber === question.answerIndex) return 'exam-option correct';
    if (finished && answers[questionNumber] === optionNumber) return 'exam-option wrong';
    if (answers[questionNumber] === optionNumber) return 'exam-option selected';
    return 'exam-option';
  }

  const score = questions.filter((q, i) => answers[i] === q.answerIndex).length;

  return (
    <main className="exam">
      <h1>Exam Mode</h1>
      <p className="exam-intro">
        Upload your lecture PDF or slides. We will make practice questions from it.
      </p>

      <div className="exam-controls">
        <input
          type="file"
          accept=".pdf,.pptx,.docx"
          onChange={(e) => setFile(e.target.files[0] || null)}
        />

        <label>
          Questions
          <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
            <option value={5}>5</option>
            <option value={10}>10</option>
            <option value={15}>15</option>
          </select>
        </label>

        <button className="exam-button" onClick={handleGenerate} disabled={loading}>
          {loading ? 'Making questions...' : 'Make questions'}
        </button>
      </div>

      {error && <p className="exam-error">{error}</p>}

      {questions.map((question, qi) => (
        <section key={qi} className="exam-question">
          <h2>
            {qi + 1}. {question.question}
          </h2>

          {question.options.map((option, oi) => (
            <button
              key={oi}
              className={optionClass(question, qi, oi)}
              onClick={() => chooseOption(qi, oi)}
            >
              {option}
            </button>
          ))}

          {finished && <p className="exam-explain">{question.explanation}</p>}
        </section>
      ))}

      {questions.length > 0 && !finished && (
        <button className="exam-button" onClick={() => setFinished(true)}>
          Submit answers
        </button>
      )}

      {finished && (
        <p className="exam-score">
          Your score: {score} / {questions.length}
        </p>
      )}
    </main>
  );
}