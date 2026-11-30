'use strict';

// server/src/routes/pdfs.js
// Connects URLs to controller functions and handles errors in one place.
// index.js mounts this router at /api/pdfs.

const express = require('express');
const multer = require('multer');
const controller = require('../controllers/pdfs');

const router = express.Router();

// Keep the uploaded PDF in memory (it is saved to the database), maximum 25 MB.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

// Wraps an async handler so any error goes to the error middleware below.
function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

router.get('/highlights', asyncHandler(controller.listHighlights));
router.post('/highlights', asyncHandler(controller.createHighlight));
router.delete('/highlights/:id', asyncHandler(controller.deleteHighlight));

router.post('/highlighted-pdf', upload.single('pdf'), asyncHandler(controller.saveHighlightedPdf));
router.get('/highlighted-pdf', asyncHandler(controller.getHighlightedPdf));

// Central error handler (it has 4 arguments, so Express knows it handles errors).
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  // Upload problems, for example a file bigger than 25 MB.
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: error.code === 'LIMIT_FILE_SIZE' ? 'PDF size cannot exceed 25 MB' : error.message,
    });
  }

  // Errors made with httpError() are safe to show.
  if (error && error.expose === true && error.status) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error('[pdfs] Unexpected error:', error && error.message ? error.message : error);
  return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

module.exports = router;
