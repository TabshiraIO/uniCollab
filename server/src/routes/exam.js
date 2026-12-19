'use strict';

//library  theke function 

const express = require('express');
const multer = require('multer');
const { readFileSource, readMaterialText } = require('../services/fileReader');
const { makeQuestions, gradeAnswers } = require('../services/examService');
//route , upload , limit  15 mb  kore 
const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
});

const MAX_ID = 2147483647; // the biggest value a PostgreSQL INTEGER can hold
const MAX_NOTES = 5; // at most 5 saved notes in one request
const MIN_TEXT = 50; // a source with less text than this is treated as empty
const MAX_PREVIOUS = 100; // at most 100 old questions are accepted
const MAX_GRADE_ITEMS = 20; // at most 20 written answers are marked at once

// "3,5,7" -> [3, 5, 7] likha thik  kore , extra gula baad
function parseIds(raw) {
  if (typeof raw !== 'string') return [];
  const ids = raw
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id >= 1 && id <= MAX_ID);
  return [...new Set(ids)].slice(0, MAX_NOTES);
}

// the old questions come as a JSON text, for example '["Q1","Q2"]'
function parsePrevious(raw) {
  if (typeof raw !== 'string') return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((q) => typeof q === 'string').slice(-MAX_PREVIOUS);
  } catch (parseError) {
    return [];
  }
}

// one place for all error replies
function sendError(res, error) {
  if (error.status === 400 || error.status === 404) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error.status === 429) {
    return res.status(503).json({ error: 'The AI is busy right now. Please try again in a minute.' });
  }
  if (error.status === 502) {
    return res.status(502).json({ error: error.message });
  }
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
}

// request nibe.. koyta question , student kichu likhse kina check
router.post('/generate', upload.single('file'), async (req, res) => {
  try {
    const count = Math.min(Number(req.body.count) || 10, 20);

    // new name is userInput, the old name extraQuestions still works
    const rawExtra =
      typeof req.body.userInput === 'string'
        ? req.body.userInput
        : typeof req.body.extraQuestions === 'string'
          ? req.body.extraQuestions
          : '';
    const extraQuestions = rawExtra;
    const hasExtra = extraQuestions.trim().length >= 20;

    const previousQuestions = parsePrevious(req.body.previousQuestions);

    // 1) the saved notes the student selected
    const sources = [];
    for (const id of parseIds(req.body.materialIds)) {
      sources.push(await readMaterialText(id));
    }

    // 2) a file or picture uploaded right now
    if (req.file) {
      sources.push(await readFileSource(req.file));
    }

    // a source is usable when it has enough words, or a picture / scanned PDF for the AI to look at
    const readable = sources.filter(
      (source) => source.text.length >= MIN_TEXT || (source.media && source.media.length > 0)
    );

    if (readable.length === 0 && !hasExtra) {
      if (sources.length > 0) {
        return res.status(400).json({ error: 'No readable text found in the file.' });
      }
      return res
        .status(400)
        .json({ error: 'Choose a note, upload a file or picture, or write a sample question or topic first.' });
    }

    // 3) the student's own input and the old questions are passed on as well
    const questions = await makeQuestions({
      sources: readable,
      extraQuestions,
      count,
      previousQuestions,
    });
    return res.json({ questions });
  } catch (error) {
    console.error('[exam]', error.message);
    if (!error.status) {
      return res.status(500).json({ error: 'Could not make questions. Please try again.' });
    }
    return sendError(res, error);
  }
});

// marks the written answers (short, long, code) with the AI
router.post('/grade', express.json({ limit: '1mb' }), async (req, res) => {
  try {
    const raw = req.body && Array.isArray(req.body.items) ? req.body.items : [];

    const items = raw
      .filter(
        (it) =>
          it &&
          Number.isInteger(it.index) &&
          typeof it.question === 'string' &&
          typeof it.modelAnswer === 'string' &&
          typeof it.studentAnswer === 'string'
      )
      .slice(0, MAX_GRADE_ITEMS);

    if (items.length === 0) {
      return res.status(400).json({ error: 'There are no answers to check.' });
    }

    const results = await gradeAnswers(items);
    return res.json({ results });
  } catch (error) {
    console.error('[exam grade]', error.message);
    if (!error.status) {
      return res.status(500).json({ error: 'Could not check the answers. Please try again.' });
    }
    return sendError(res, error);
  }
});

// Handles upload problems, for example a file that is too big.
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'The file is too big. The maximum size is 15 MB.' });
  }

  console.error('[exam] Unexpected error:', error && error.message ? error.message : error);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

module.exports = router;