'use strict';

const express = require('express');
const controller = require('../controllers/courseGroups');

const router = express.Router();

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

router.get(
  '/courses/:courseId/group',
  asyncHandler(controller.getCourseGroup)
);

router.post(
  '/courses/:courseId/group',
  asyncHandler(controller.createCourseGroup)
);

router.post(
  '/course-groups/:groupId/join',
  asyncHandler(controller.joinCourseGroup)
);

router.get(
  '/course-groups/:groupId/messages',
  asyncHandler(controller.getGroupMessages)
);

router.post(
  '/course-groups/:groupId/messages',
  asyncHandler(controller.sendGroupMessage)
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  if (error.expose && error.status) {
    return res.status(error.status).json({
      error: error.message
    });
  }

  console.error('[courseGroups] Error:', error.message);

  res.status(500).json({
    error: 'Something went wrong. Please try again.'
  });
});

module.exports = router;
