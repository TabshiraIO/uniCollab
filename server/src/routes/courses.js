'use strict';

const path = require('path');
const express = require('express');
const multer = require('multer');
const controller = require('../controllers/courses');

const router = express.Router();

const ALLOWED_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
];

const upload = multer({
  storage: multer.diskStorage({
    destination: controller.UPLOAD_DIR,
    filename: (req, file, callback) => {
      const extension = path
        .extname(file.originalname)
        .slice(0, 10);

      const storedName =
        `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;

      callback(null, storedName);
    },
  }),

  limits: {
    fileSize: 25 * 1024 * 1024,
  },

  fileFilter: (req, file, callback) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) {
      return callback(null, true);
    }

    return callback(
      controller.httpError(
        400,
        'This file type is not allowed.'
      )
    );
  },
});

function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(
      handler(req, res, next)
    ).catch(next);
  };
}

// Course routes
router.get(
  '/courses',
  asyncHandler(controller.listCourses)
);

router.post(
  '/courses',
  asyncHandler(controller.createCourse)
);

router.put(
  '/courses/:id',
  asyncHandler(controller.updateCourse)
);

router.delete(
  '/courses/:id',
  asyncHandler(controller.deleteCourse)
);

// Course notes
router.get(
  '/courses/:courseId/materials',
  asyncHandler(controller.listMaterials)
);

router.post(
  '/courses/:courseId/materials',
  upload.single('file'),
  asyncHandler(controller.uploadMaterial)
);

// Recent materials
router.get(
  '/materials',
  asyncHandler(controller.listRecentMaterials)
);

// Individual material operations
router.get(
  '/materials/:id/file',
  asyncHandler(controller.sendMaterialFile)
);

router.put(
  '/materials/:id',
  asyncHandler(controller.updateMaterial)
);

router.delete(
  '/materials/:id',
  asyncHandler(controller.deleteMaterial)
);

// Handle errors from this router, including Multer errors.
router.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error:
        error.code === 'LIMIT_FILE_SIZE'
          ? 'File size cannot exceed 25 MB.'
          : error.message,
    });
  }

  if (error?.expose === true && error.status) {
    return res.status(error.status).json({
      error: error.message,
    });
  }

  console.error(
    '[courses] Unexpected error:',
    error?.message || error
  );

  return res.status(500).json({
    error: 'Something went wrong on the server. Please try again.',
  });
});

module.exports = router;