require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());
const cookieParser = require('cookie-parser');
const createAuthRouter = require('./auth.cjs');
app.use(cookieParser());
app.use('/api/auth', createAuthRouter());

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const UPLOAD_DIR = path.join(__dirname, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });


const ALLOWED = [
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
    destination: UPLOAD_DIR,
    filename: (req, file, cb) =>
      cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname)),
  }),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
  fileFilter: (req, file, cb) =>
    ALLOWED.includes(file.mimetype) ? cb(null, true) : cb(new Error('This file type is not allowed')),
});


app.get('/api/courses', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM courses ORDER BY code');
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.post('/api/courses', async (req, res) => {
  const { code, title } = req.body;
  if (!code || !title) return res.status(400).json({ error: 'code and title required' });
  try {
    const { rows } = await pool.query(
      'INSERT INTO courses (code, title) VALUES ($1,$2) RETURNING *',
      [code, title]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.put('/api/courses/:id', async (req, res) => {
  const { code, title } = req.body;
  if (!code || !title) return res.status(400).json({ error: 'code and title required' });
  try {
    const { rows } = await pool.query(
      'UPDATE courses SET code=$1, title=$2 WHERE id=$3 RETURNING *',
      [code, title, req.params.id]
    );
    if (!rows.length) return res.sendStatus(404);
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.delete('/api/courses/:id', async (req, res) => {
  try {
    const files = await pool.query(
      'SELECT stored_name FROM materials WHERE course_id=$1',
      [req.params.id]
    );
    const del = await pool.query('DELETE FROM courses WHERE id=$1 RETURNING id', [req.params.id]);
    if (!del.rows.length) return res.sendStatus(404);
    files.rows.forEach((f) =>
      fs.unlink(path.join(UPLOAD_DIR, f.stored_name), () => {})
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.post('/api/courses/:courseId/materials', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file' });
   
    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    try {
      const { rows } = await pool.query(
        `INSERT INTO materials (course_id, title, original_name, stored_name, mime_type, size_bytes)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [req.params.courseId, req.body.title || originalName, originalName,
         req.file.filename, req.file.mimetype, req.file.size]
      );
      res.status(201).json(rows[0]);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });
});


app.get('/api/courses/:courseId/materials', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, title, original_name, mime_type, size_bytes, created_at
       FROM materials WHERE course_id=$1 ORDER BY created_at DESC`,
      [req.params.courseId]
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.get('/api/materials/:id/file', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM materials WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.sendStatus(404);
    const m = rows[0];
    res.setHeader('Content-Type', m.mime_type);
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(m.original_name)}`);
    res.sendFile(path.join(UPLOAD_DIR, m.stored_name));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.put('/api/materials/:id', async (req, res) => {
  const title = (req.body.title || '').trim();
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    const { rows } = await pool.query(
      `UPDATE materials SET title=$1 WHERE id=$2
       RETURNING id, title, original_name, mime_type, size_bytes, created_at`,
      [title, req.params.id]
    );
    if (!rows.length) return res.sendStatus(404);
    res.json(rows[0]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});


app.delete('/api/materials/:id', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'DELETE FROM materials WHERE id=$1 RETURNING stored_name',
      [req.params.id]
    );
    if (!rows.length) return res.sendStatus(404);
    fs.unlink(path.join(UPLOAD_DIR, rows[0].stored_name), () => {});
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(process.env.PORT || 5001, () =>
  console.log('Notes server running on port ' + (process.env.PORT || 5001))
);