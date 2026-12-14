'use strict';

// server/src/routes/exam.js
// POST /api/exam/generate
// form-data: count, materialIds (like "3,5"), file (optional), extraQuestions (optional)

const express = require('express');
const multer = require('multer');
const { readFileText, readMaterialText } = require('../services/fileReader');
const { makeQuestions } = require('../services/examService');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
});

const MAX_ID = 2147483647; // the biggest value a PostgreSQL INTEGER can hold
const MAX_NOTES = 5; // at most 5 saved notes in one request
const MIN_TEXT = 50; // a source with less text than this is treated as empty

// "3,5,7" -> [3, 5, 7] (only valid ids, no duplicates)
function parseIds(raw) {
  if (typeof raw !== 'string') return [];
  const ids = raw
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isInteger(id) && id >= 1 && id <= MAX_ID);
  return [...new Set(ids)].slice(0, MAX_NOTES);
}

router.post('/generate', upload.single('file'), async (req, res) => {
  try {
    const count = Math.min(Number(req.body.count) || 10, 20);
    const extraQuestions = typeof req.body.extraQuestions === 'string' ? req.body.extraQuestions : '';
    const hasExtra = extraQuestions.trim().length >= 20;

    // 1) the saved notes the student selected
    const sources = [];
    for (const id of parseIds(req.body.materialIds)) {
      sources.push(await readMaterialText(id));
    }

    // 2) a file uploaded right now
    if (req.file) {
      sources.push({ title: req.file.originalname, text: await readFileText(req.file) });
    }

    const readable = sources.filter((source) => source.text.length >= MIN_TEXT);

    if (readable.length === 0 && !hasExtra) {
      if (sources.length > 0) {
        return res
          .status(400)
          .json({ error: 'No readable text found (it may be a scanned PDF or an image).' });
      }
      return res
        .status(400)
        .json({ error: 'Choose a note, upload a file, or paste some practice questions first.' });
    }

    // 3) the student's own questions are passed on as well
    const questions = await makeQuestions({ sources: readable, extraQuestions, count });
    return res.json({ questions });
  } catch (error) {
    console.error('[exam]', error.message);

    if (error.status === 400 || error.status === 404) {
      return res.status(error.status).json({ error: error.message });
    }
    if (error.status === 429) {
      return res.status(503).json({ error: 'The AI is busy right now. Please try again in a minute.' });
    }
    return res.status(500).json({ error: 'Could not make questions. Please try again.' });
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
