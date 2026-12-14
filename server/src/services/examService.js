'use strict';

// server/src/services/examService.js
// Turns study material (and the student's own practice questions) into
// multiple-choice questions using Gemini (through llm.js).

const { generateReply } = require('./llm');

const MAX_TEXT_CHARS = 30000; // all notes together are cut to this size
const MAX_EXTRA_CHARS = 5000; // the student's own questions are cut to this size

function makeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// sources = [{ title, text }], extra = the student's own questions (text)
function buildPrompt(sources, extra, count) {
  const parts = [
    `You are an exam setter. Write ${count} multiple-choice questions for a university student.`,
    'Write the questions in the same language as the material.',
  ];

  if (sources.length > 0) {
    parts.push('Use ONLY the study material below for the facts and for the correct answers.');
  } else {
    parts.push('Base the new questions on the topics of the practice questions below. Only ask things you are sure about.');
  }

  if (extra) {
    parts.push(
      'The student also gave these practice questions. Use them as a guide for topics and style, ' +
        'and write similar new questions:\n' + extra
    );
  }

  parts.push(
    'Return ONLY valid JSON, with no extra text, in exactly this format:\n' +
      '[{"question":"...","options":["...","...","...","..."],"answerIndex":0,"explanation":"..."}]'
  );

  if (sources.length > 0) {
    // every note gets the same share of the allowed size
    const share = Math.floor(MAX_TEXT_CHARS / sources.length);
    const material = sources.map((s) => `--- ${s.title} ---\n${s.text.slice(0, share)}`).join('\n\n');
    parts.push(`Study material:\n${material}`);
  }

  return parts.join('\n\n');
}

async function makeQuestions({ sources, extraQuestions, count }) {
  const extra = (extraQuestions || '').trim().slice(0, MAX_EXTRA_CHARS);
  const raw = await generateReply([], buildPrompt(sources, extra, count));
  const json = raw.replace(/```json|```/g, '').trim();

  let questions;
  try {
    questions = JSON.parse(json);
  } catch (parseError) {
    throw makeError(502, 'The AI answer was not valid JSON.');
  }

  // keep only well-formed questions
  const valid = (Array.isArray(questions) ? questions : []).filter(
    (q) =>
      q &&
      typeof q.question === 'string' &&
      Array.isArray(q.options) &&
      q.options.length >= 2 &&
      Number.isInteger(q.answerIndex) &&
      q.answerIndex >= 0 &&
      q.answerIndex < q.options.length
  );

  if (valid.length === 0) throw makeError(502, 'No usable questions were made.');
  return valid;
}

module.exports = { makeQuestions };
