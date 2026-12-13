'use strict';

const express = require('express');
const multer = require('multer');
const controller = require('../controllers/courseGroups');

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: controller.MAX_FILE_SIZE || 25 * 1024 * 1024,
  },
});

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(
      handler(req, res, next)
    ).catch(next);
  };
}

// GET /api/courses/:courseId/group
router.get(
  '/courses/:courseId/group',
  asyncHandler(controller.getCourseGroup)
);

// POST /api/courses/:courseId/group
router.post(
  '/courses/:courseId/group',
  asyncHandler(controller.createCourseGroup)
);

// POST /api/course-groups/:groupId/join
router.post(
  '/course-groups/:groupId/join',
  asyncHandler(controller.joinCourseGroup)
);

// GET /api/course-groups/:groupId/messages
router.get(
  '/course-groups/:groupId/messages',
  asyncHandler(controller.getGroupMessages)
);

// POST /api/course-groups/:groupId/messages
router.post(
  '/course-groups/:groupId/messages',
  asyncHandler(controller.sendGroupMessage)
);

// DELETE /api/course-groups/:groupId/messages/:messageId
router.delete(
  '/course-groups/:groupId/messages/:messageId',
  asyncHandler(controller.deleteGroupMessage)
);

// POST /api/course-groups/:groupId/attachments
// Supports voice messages, photos and files.
router.post(
  '/course-groups/:groupId/attachments',
  upload.single('file'),
  asyncHandler(controller.uploadGroupAttachment)
);

// GET /api/course-groups/:groupId/messages/:messageId/file
router.get(
  '/course-groups/:groupId/messages/:messageId/file',
  asyncHandler(controller.getGroupAttachment)
);

// Handle errors from this router, including Multer errors.
router.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'File size cannot exceed 25 MB.',
      });
    }

    return res.status(400).json({
      error: error.message,
    });
  }

  if (error?.expose === true && error.status) {
    return res.status(error.status).json({
      error: error.message,
    });
  }

  console.error(
    '[courseGroups] Unexpected error:',
    error?.message || error
  );

  return res.status(500).json({
    error: 'Something went wrong on the server. Please try again.',
  });
});

module.exports = router;