'use strict';

const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_ID = 2147483647;
const MAX_CODE_LENGTH = 20;
const MAX_COURSE_TITLE_LENGTH = 150;
const MAX_MATERIAL_TITLE_LENGTH = 200;
const MAX_FILE_NAME_LENGTH = 255;

const MATERIAL_COLUMNS =
  'id, course_id, title, original_name, mime_type, size_bytes, created_at';

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

function parseId(raw, label) {
  if (
    typeof raw !== 'string' ||
    !/^[0-9]+$/.test(raw)
  ) {
    throw httpError(400, `Invalid ${label} id.`);
  }

  const id = Number(raw);

  if (
    !Number.isSafeInteger(id) ||
    id < 1 ||
    id > MAX_ID
  ) {
    throw httpError(400, `Invalid ${label} id.`);
  }

  return id;
}

function readText(value, label, maxLength) {
  if (typeof value !== 'string') {
    throw httpError(400, `${label} is required.`);
  }

  const text = value.trim();

  if (!text) {
    throw httpError(400, `${label} is required.`);
  }

  if (text.length > maxLength) {
    throw httpError(
      400,
      `${label} is too long (maximum ${maxLength} characters).`
    );
  }

  if (text.includes('\u0000')) {
    throw httpError(400, `${label} contains invalid characters.`);
  }

  return text;
}

function readCourseFields(body) {
  const data = body || {};

  return {
    code: readText(
      data.code,
      'Course code',
      MAX_CODE_LENGTH
    ),
    title: readText(
      data.title,
      'Course title',
      MAX_COURSE_TITLE_LENGTH
    ),
  };
}

function removeStoredFile(storedName) {
  if (!storedName) return;

  fs.unlink(
    path.join(UPLOAD_DIR, path.basename(storedName)),
    () => {}
  );
}

// GET /api/courses

async function listCourses(req, res) {
  const result = await pool.query(
    `SELECT id, code, title
     FROM courses
     ORDER BY code, id`
  );

  return res.json(result.rows);
}

// POST /api/courses
// Courses are shared by all users, so reuse an existing course with the same code.

async function createCourse(req, res) {
  const { code, title } = readCourseFields(req.body);

  const existing = await pool.query(
    `SELECT id, code, title
     FROM courses
     WHERE UPPER(code) = UPPER($1)
     ORDER BY id
     LIMIT 1`,
    [code]
  );

  if (existing.rows.length > 0) {
    return res.status(200).json(existing.rows[0]);
  }

  const result = await pool.query(
    `INSERT INTO courses (code, title)
     VALUES ($1, $2)
     RETURNING id, code, title`,
    [code, title]
  );

  return res.status(201).json(result.rows[0]);
}

// PUT /api/courses/:id

async function updateCourse(req, res) {
  const id = parseId(req.params.id, 'course');
  const { code, title } = readCourseFields(req.body);

  const result = await pool.query(
    `UPDATE courses
     SET code = $1,
         title = $2
     WHERE id = $3
     RETURNING id, code, title`,
    [code, title, id]
  );

  if (result.rows.length === 0) {
    throw httpError(404, 'Course not found.');
  }

  return res.json(result.rows[0]);
}

// DELETE /api/courses/:id

async function deleteCourse(req, res) {
  const id = parseId(req.params.id, 'course');

  const files = await pool.query(
    `SELECT stored_name
     FROM materials
     WHERE course_id = $1`,
    [id]
  );

  const deleted = await pool.query(
    `DELETE FROM courses
     WHERE id = $1
     RETURNING id`,
    [id]
  );

  if (deleted.rows.length === 0) {
    throw httpError(404, 'Course not found.');
  }

  files.rows.forEach((file) => {
    removeStoredFile(file.stored_name);
  });

  return res.json({ ok: true });
}

// GET /api/courses/:courseId/materials

async function listMaterials(req, res) {
  const courseId = parseId(
    req.params.courseId,
    'course'
  );

  const result = await pool.query(
    `SELECT ${MATERIAL_COLUMNS}
     FROM materials
     WHERE course_id = $1
     ORDER BY created_at DESC, id DESC`,
    [courseId]
  );

  return res.json(result.rows);
}

// GET /api/materials
// Returns recent uploaded materials.

async function listRecentMaterials(req, res) {
  const result = await pool.query(
    `SELECT
       m.id,
       m.course_id,
       c.code AS course_code,
       c.title AS course_title,
       m.title,
       m.original_name,
       m.mime_type,
       m.size_bytes,
       m.created_at
     FROM materials m
     JOIN courses c
       ON c.id = m.course_id
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT 50`
  );

  return res.json(result.rows);
}

// POST /api/courses/:courseId/materials
// Uploads a note and automatically announces it in the course group.

async function uploadMaterial(req, res) {
  const file = req.file;

  if (!file) {
    throw httpError(400, 'No file was uploaded.');
  }

  const storedName = file.filename;

  const client = await pool.connect();

  try {
    const courseId = parseId(
      req.params.courseId,
      'course'
    );

    const course = await client.query(
      `SELECT id
       FROM courses
       WHERE id = $1`,
      [courseId]
    );

    if (course.rows.length === 0) {
      throw httpError(404, 'Course not found.');
    }

    const originalName = Buffer.from(
      file.originalname,
      'latin1'
    )
      .toString('utf8')
      .replaceAll('\u0000', '')
      .slice(0, MAX_FILE_NAME_LENGTH);

    const rawTitle =
      typeof req.body?.title === 'string'
        ? req.body.title.trim()
        : '';

    const title = (
      rawTitle || originalName
    ).slice(0, MAX_MATERIAL_TITLE_LENGTH);

    if (!title) {
      throw httpError(400, 'Title is required.');
    }

    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO materials (
         course_id,
         title,
         original_name,
         stored_name,
         mime_type,
         size_bytes
       )
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${MATERIAL_COLUMNS}`,
      [
        courseId,
        title,
        originalName,
        storedName,
        file.mimetype,
        file.size,
      ]
    );

    const material = result.rows[0];

    // Find the course group, if one already exists.
    const groupResult = await client.query(
      `SELECT id, created_by
       FROM course_groups
       WHERE course_id = $1
       LIMIT 1`,
      [courseId]
    );

    if (groupResult.rows.length > 0) {
      const group = groupResult.rows[0];

      // Use the uploader as the sender when available.
      // The group creator is a fallback for systems where req.user
      // is not attached to this upload request.
      const senderId = req.user?.id || group.created_by;

      await client.query(
        `INSERT INTO group_messages (
           group_id,
           sender_id,
           content,
           material_id,
           message_type
         )
         VALUES ($1, $2, $3, $4, 'system')`,
        [
          group.id,
          senderId,
          `shared a new course note: ${title}`,
          material.id,
        ]
      );
    }

    await client.query('COMMIT');

    return res.status(201).json(material);
  } catch (error) {
    await client.query('ROLLBACK');
    removeStoredFile(storedName);
    throw error;
  } finally {
    client.release();
  }
}

// GET /api/materials/:id/file

async function sendMaterialFile(req, res) {
  const id = parseId(
    req.params.id,
    'material'
  );

  const result = await pool.query(
    `SELECT
       title,
       original_name,
       stored_name,
       mime_type
     FROM materials
     WHERE id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    throw httpError(404, 'File not found.');
  }

  const material = result.rows[0];

  const filePath = path.join(
    UPLOAD_DIR,
    path.basename(material.stored_name)
  );

  try {
    await fs.promises.access(filePath);
  } catch {
    throw httpError(
      404,
      'The file is missing on this server.'
    );
  }

  res.setHeader(
    'Content-Type',
    material.mime_type || 'application/octet-stream'
  );

  res.setHeader(
    'X-Content-Type-Options',
    'nosniff'
  );

  res.setHeader(
    'Content-Disposition',
    `inline; filename*=UTF-8''${encodeURIComponent(
      material.original_name
    )}`
  );

  return res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) {
      res.status(404).end();
    }
  });
}

// PUT /api/materials/:id

async function updateMaterial(req, res) {
  const id = parseId(
    req.params.id,
    'material'
  );

  const title = readText(
    (req.body || {}).title,
    'Title',
    MAX_MATERIAL_TITLE_LENGTH
  );

  const result = await pool.query(
    `UPDATE materials
     SET title = $1
     WHERE id = $2
     RETURNING ${MATERIAL_COLUMNS}`,
    [title, id]
  );

  if (result.rows.length === 0) {
    throw httpError(404, 'Material not found.');
  }

  return res.json(result.rows[0]);
}

// DELETE /api/materials/:id

async function deleteMaterial(req, res) {
  const id = parseId(
    req.params.id,
    'material'
  );

  const result = await pool.query(
    `DELETE FROM materials
     WHERE id = $1
     RETURNING stored_name`,
    [id]
  );

  if (result.rows.length === 0) {
    throw httpError(404, 'Material not found.');
  }

  removeStoredFile(result.rows[0].stored_name);

  return res.json({ ok: true });
}

module.exports = {
  UPLOAD_DIR,
  httpError,
  listCourses,
  createCourse,
  updateCourse,
  deleteCourse,
  listMaterials,
  listRecentMaterials,
  uploadMaterial,
  sendMaterialFile,
  updateMaterial,
  deleteMaterial,
};