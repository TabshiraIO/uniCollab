'use strict';

// server/src/routes/courses.js
// Connects URLs to controller functions and handles errors in one place.
// index.js mounts this router at /api (not /api/courses), because the material URLs
// start with /api/materials. The full paths are written below, so the URLs stay
// exactly the same as in the original notes app.

const path = require('path');
const express = require('express');
const multer = require('multer');
const controller = require('../controllers/courses');

const router = express.Router();

// Only these file types can be uploaded (checked by the type the browser reports).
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
    // A random name stops two students' files with the same name from overwriting each other.
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname).slice(0, 10);
      callback(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`);
    },
  }),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (req, file, callback) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) return callback(null, true);
    return callback(controller.httpError(400, 'This file type is not allowed.'));
  },
});

// Wraps an async handler so any error goes to the error middleware below.
function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

router.get('/courses', asyncHandler(controller.listCourses));
router.post('/courses', asyncHandler(controller.createCourse));
router.put('/courses/:id', asyncHandler(controller.updateCourse));
router.delete('/courses/:id', asyncHandler(controller.deleteCourse));

router.get('/courses/:courseId/materials', asyncHandler(controller.listMaterials));
router.post('/courses/:courseId/materials', upload.single('file'), asyncHandler(controller.uploadMaterial));

router.get('/materials', asyncHandler(controller.listRecentMaterials));
router.get('/materials/:id/file', asyncHandler(controller.sendMaterialFile));
router.put('/materials/:id', asyncHandler(controller.updateMaterial));
router.delete('/materials/:id', asyncHandler(controller.deleteMaterial));

// Central error handler (it has 4 arguments, so Express knows it handles errors).
router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);

  // Upload problems, for example a file bigger than 25 MB.
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: error.code === 'LIMIT_FILE_SIZE' ? 'File size cannot exceed 25 MB.' : error.message,
    });
  }

  // Errors made with httpError() are safe to show.
  if (error && error.expose === true && error.status) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error('[courses] Unexpected error:', error && error.message ? error.message : error);
  return res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

module.exports = router;
