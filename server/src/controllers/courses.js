'use strict';
const fs = require('fs');
const path = require('path');
const pool = require('../db/pool');

// Uploaded files are saved in server/uploads. The root .gitignore ignores "uploads/",
// so the files are never committed. Each computer keeps its own uploads folder.
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_ID = 2147483647; // the biggest value a PostgreSQL INTEGER can hold
const MAX_CODE_LENGTH = 20; // same as courses.code VARCHAR(20)
const MAX_COURSE_TITLE_LENGTH = 150; // same as courses.title VARCHAR(150)
const MAX_MATERIAL_TITLE_LENGTH = 200; // same as materials.title VARCHAR(200)
const MAX_FILE_NAME_LENGTH = 255; // same as materials.original_name VARCHAR(255)

// The columns we send to the browser. stored_name stays on the server.
const MATERIAL_COLUMNS = 'id, course_id, title, original_name, mime_type, size_bytes, created_at';

// ---------- helpers ----------

// An error that is safe to show to the user (the route's error middleware checks "expose").
function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

// Accept only whole numbers from 1 to 2147483647. Anything else is a 400, not a database error.
function parseId(raw, label) {
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) throw httpError(400, `Invalid ${label} id.`);
  const id = Number(raw);
  if (id < 1 || id > MAX_ID) throw httpError(400, `Invalid ${label} id.`);
  return id;
}

// A text field must be a non-empty string (after trim), not too long, and without NUL characters
// (PostgreSQL cannot store them).
function readText(value, label, maxLength) {
  if (typeof value !== 'string') throw httpError(400, `${label} is required.`);
  const text = value.trim();
  if (!text) throw httpError(400, `${label} is required.`);
  if (text.length > maxLength) throw httpError(400, `${label} is too long (maximum ${maxLength} characters).`);
  if (text.includes('\u0000')) throw httpError(400, `${label} contains invalid characters.`);
  return text;
}

function readCourseFields(body) {
  const data = body || {};
  return {
    code: readText(data.code, 'Course code', MAX_CODE_LENGTH),
    title: readText(data.title, 'Course title', MAX_COURSE_TITLE_LENGTH),
  };
}

// Delete a file from the uploads folder. We never fail the request because of this:
// the database is the source of truth. basename() makes sure we can only touch uploads/.
function removeStoredFile(storedName) {
  if (!storedName) return;
  fs.unlink(path.join(UPLOAD_DIR, path.basename(storedName)), () => {});
}

// ---------- courses ----------

// GET /api/courses
async function listCourses(req, res) {
  const result = await pool.query('SELECT id, code, title FROM courses ORDER BY code, id');
  res.json(result.rows);
}

// POST /api/courses   body: { code, title }
async function createCourse(req, res) {
  const { code, title } = readCourseFields(req.body);
  const result = await pool.query(
    'INSERT INTO courses (code, title) VALUES ($1, $2) RETURNING id, code, title',
    [code, title]
  );
  res.status(201).json(result.rows[0]);
}

// PUT /api/courses/:id   body: { code, title }
async function updateCourse(req, res) {
  const id = parseId(req.params.id, 'course');
  const { code, title } = readCourseFields(req.body);
  const result = await pool.query(
    'UPDATE courses SET code = $1, title = $2 WHERE id = $3 RETURNING id, code, title',
    [code, title, id]
  );
  if (result.rows.length === 0) throw httpError(404, 'Course not found.');
  res.json(result.rows[0]);
}

// DELETE /api/courses/:id
async function deleteCourse(req, res) {
  const id = parseId(req.params.id, 'course');

  // Read the file names first: the materials rows disappear with the course (ON DELETE CASCADE).
  const files = await pool.query('SELECT stored_name FROM materials WHERE course_id = $1', [id]);
  const deleted = await pool.query('DELETE FROM courses WHERE id = $1 RETURNING id', [id]);
  if (deleted.rows.length === 0) throw httpError(404, 'Course not found.');

  files.rows.forEach((file) => removeStoredFile(file.stored_name));
  res.json({ ok: true });
}

// ---------- materials ----------
// GET /api/materials?limit=5
// The newest materials from ALL courses (for the Dashboard). Not the same as
// GET /api/courses/:courseId/materials, which lists the materials of one course.
async function listRecentMaterials(req, res) {
  const requested = Number.parseInt(req.query.limit, 10);
  // Default 5, never more than 20, so one request cannot ask for the whole table.
  const limit = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), 20) : 5;
  const result = await pool.query(
    `SELECT m.id, m.title, m.original_name, m.mime_type, m.size_bytes, m.created_at,
            m.course_id, c.code AS course_code
       FROM materials m
       JOIN courses c ON c.id = m.course_id
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT $1`,
    [limit]
  );
  res.json(result.rows);
}

// GET /api/courses/:courseId/materials
async function listMaterials(req, res) {
  const courseId = parseId(req.params.courseId, 'course');
  const result = await pool.query(
    `SELECT ${MATERIAL_COLUMNS}
       FROM materials
      WHERE course_id = $1
      ORDER BY created_at DESC, id DESC`,
    [courseId]
  );
  res.json(result.rows);
}

// POST /api/courses/:courseId/materials   (multipart form: file, title?)
// multer has already saved the file to disk when this function runs. So if anything
// goes wrong here, we must delete that file again, or it would stay forever.
async function uploadMaterial(req, res) {
  const file = req.file;
  if (!file) throw httpError(400, 'No file was uploaded.');

  try {
    const courseId = parseId(req.params.courseId, 'course');

    const course = await pool.query('SELECT 1 FROM courses WHERE id = $1', [courseId]);
    if (course.rows.length === 0) throw httpError(404, 'Course not found.');

    // Browsers send file names as latin1 bytes. This converts them back to proper UTF-8
    // (so Bangla or accented names are not broken).
    const originalName = Buffer.from(file.originalname, 'latin1')
      .toString('utf8')
      .replaceAll('\u0000', '')
      .slice(0, MAX_FILE_NAME_LENGTH);

    const rawTitle = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const title = (rawTitle || originalName).slice(0, MAX_MATERIAL_TITLE_LENGTH);
    if (!title) throw httpError(400, 'Title is required.');

    const result = await pool.query(
      `INSERT INTO materials (course_id, title, original_name, stored_name, mime_type, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING ${MATERIAL_COLUMNS}`,
      [courseId, title, originalName, file.filename, file.mimetype, file.size]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    removeStoredFile(file.filename);
    throw error;
  }
}

// GET /api/materials/:id/file   (shows the file inside the page, for example in an iframe)
async function sendMaterialFile(req, res) {
  const id = parseId(req.params.id, 'material');
  const result = await pool.query(
    'SELECT title, original_name, stored_name, mime_type FROM materials WHERE id = $1',
    [id]
  );
  if (result.rows.length === 0) throw httpError(404, 'File not found.');

  const material = result.rows[0];
  const filePath = path.join(UPLOAD_DIR, path.basename(material.stored_name));

  // The database row can exist while the file does not (for example when the row came
  // from another computer). We check first so we can send a clear message.
  try {
    await fs.promises.access(filePath);
  } catch (accessError) {
    throw httpError(404, 'The file is missing on this server.');
  }

  res.setHeader('Content-Type', material.mime_type);
  // nosniff: the browser must trust our Content-Type and must not guess another type.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Disposition',
    `inline; filename*=UTF-8''${encodeURIComponent(material.original_name)}`
  );
  // The callback only exists so that an aborted download does not crash the server.
  res.sendFile(filePath, () => {});
}

// PUT /api/materials/:id   body: { title }
async function updateMaterial(req, res) {
  const id = parseId(req.params.id, 'material');
  const title = readText((req.body || {}).title, 'Title', MAX_MATERIAL_TITLE_LENGTH);
  const result = await pool.query(
    `UPDATE materials SET title = $1 WHERE id = $2 RETURNING ${MATERIAL_COLUMNS}`,
    [title, id]
  );
  if (result.rows.length === 0) throw httpError(404, 'Material not found.');
  res.json(result.rows[0]);
}

// DELETE /api/materials/:id
async function deleteMaterial(req, res) {
  const id = parseId(req.params.id, 'material');
  const result = await pool.query('DELETE FROM materials WHERE id = $1 RETURNING stored_name', [id]);
  if (result.rows.length === 0) throw httpError(404, 'Material not found.');
  removeStoredFile(result.rows[0].stored_name);
  res.json({ ok: true });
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
