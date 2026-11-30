'use strict';

// server/src/routes/auth.js
// Connects the login URLs to controller functions and handles errors in one place.
// index.js mounts this router at /api/auth.

const express = require('express');
const controller = require('../controllers/auth');

const router = express.Router();

// Wraps an async handler so any error goes to the error middleware below.
function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

router.post('/register', asyncHandler(controller.register));
router.post('/login', asyncHandler(controller.login));
router.get('/me', asyncHandler(controller.me));
router.post('/logout', asyncHandler(controller.logout));

// Central error handler (it has 4 arguments, so Express knows it handles errors).
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  // Errors made with httpError() are safe to show.
  if (error && error.expose === true && error.status) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error('[auth] Unexpected error:', error && error.message ? error.message : error);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

module.exports = router;
