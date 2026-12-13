'use strict';
const express = require('express');
const controller = require('../controllers/chats');

const router = express.Router();

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

router.get('/', asyncHandler(controller.listChats));
router.post('/', asyncHandler(controller.createChat));
router.get('/:id/messages', asyncHandler(controller.getMessages));
router.post('/:id/messages', asyncHandler(controller.sendMessage));

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error && error.expose === true && error.status) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error('[chats] Unexpected error:', error && error.message ? error.message : error);
  return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

module.exports = router;