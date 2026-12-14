
'use strict';

// server/src/routes/chats.js

const express = require('express');
const multer = require('multer');
const controller = require('../controllers/chats');

const router = express.Router();

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

// Keep uploads in memory. Do not save temporary PDFs to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 1,
  },
  fileFilter(req, file, callback) {
    if (file.mimetype !== 'application/pdf') {
      return callback(
        Object.assign(new Error('Only PDF files are supported.'), {
          status: 400,
          expose: true,
        })
      );
    }

    callback(null, true);
  },
});

router.get('/', asyncHandler(controller.listChats));
router.post('/', asyncHandler(controller.createChat));
router.get('/:id/messages', asyncHandler(controller.getMessages));

// Supports both normal JSON messages and PDF multipart uploads.
router.post(
  '/:id/messages',
  upload.single('pdf'),
  asyncHandler(controller.sendMessage)
);

// Central error handler.
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  // Handle Multer upload errors with useful client-facing messages.
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'PDF is too large. The maximum file size is 25 MB.',
      });
    }

    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        error: 'Only one PDF can be uploaded at a time.',
      });
    }

    return res.status(400).json({
      error: 'There was a problem uploading your PDF.',
    });
  }

  if (error && error.expose === true && error.status) {
    return res.status(error.status).json({
      error: error.message,
    });
  }

  console.error(
    '[chats] Unexpected error:',
    error && error.message ? error.message : error
  );

  return res.status(500).json({
    error: 'Something went wrong on the server. Please try again.',
  });
});

module.exports = router;
