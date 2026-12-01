'use strict';

const pool = require('../db/pool');

const MAX_ID = 2147483647;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

function parseId(raw, label) {
  if (typeof raw !== 'string' || !/^[0-9]+$/.test(raw)) {
    throw httpError(400, `Invalid ${label} id.`);
  }

  const id = Number(raw);

  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_ID) {
    throw httpError(400, `Invalid ${label} id.`);
  }

  return id;
}

function requireUser(req) {
  if (!req.user || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
    throw httpError(401, 'Please log in first.');
  }

  return req.user.id;
}

function readMessage(value) {
  if (value === undefined || value === null) return '';

  if (typeof value !== 'string') {
    throw httpError(400, 'Invalid message.');
  }

  const content = value.trim();

  if (content.length > 5000) {
    throw httpError(400, 'Message cannot exceed 5000 characters.');
  }

  if (content.includes('\u0000')) {
    throw httpError(400, 'Message contains invalid characters.');
  }

  return content;
}

async function getCourseGroup(req, res) {
  const userId = requireUser(req);
  const courseId = parseId(req.params.courseId, 'course');

  const result = await pool.query(
    `SELECT
       cg.id,
       cg.course_id,
       cg.created_at,
       EXISTS (
         SELECT 1 FROM group_members gm
         WHERE gm.group_id = cg.id AND gm.user_id = $2
       ) AS is_member,
       (
         SELECT COUNT(*)::INTEGER
         FROM group_members gm
         WHERE gm.group_id = cg.id
       ) AS member_count
     FROM course_groups cg
     WHERE cg.course_id = $1`,
    [courseId, userId]
  );

  if (result.rows.length === 0) {
    return res.json({ exists: false });
  }

  res.json({
    exists: true,
    group: result.rows[0]
  });
}

async function createCourseGroup(req, res) {
  const userId = requireUser(req);
  const courseId = parseId(req.params.courseId, 'course');

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const course = await client.query(
      'SELECT id FROM courses WHERE id = $1',
      [courseId]
    );

    if (course.rows.length === 0) {
      throw httpError(404, 'Course not found.');
    }

    const group = await client.query(
      `INSERT INTO course_groups (course_id, created_by)
       VALUES ($1, $2)
       RETURNING id, course_id, created_at`,
      [courseId, userId]
    );

    await client.query(
      `INSERT INTO group_members (group_id, user_id)
       VALUES ($1, $2)`,
      [group.rows[0].id, userId]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Course group created successfully.',
      group: {
        ...group.rows[0],
        is_member: true,
        member_count: 1
      }
    });
  } catch (error) {
    await client.query('ROLLBACK');

    if (error.code === '23505') {
      throw httpError(409, 'A group already exists for this course.');
    }

    throw error;
  } finally {
    client.release();
  }
}

async function joinCourseGroup(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(req.params.groupId, 'group');

  const group = await pool.query(
    'SELECT id FROM course_groups WHERE id = $1',
    [groupId]
  );

  if (group.rows.length === 0) {
    throw httpError(404, 'Course group not found.');
  }

  await pool.query(
    `INSERT INTO group_members (group_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (group_id, user_id) DO NOTHING`,
    [groupId, userId]
  );

  res.json({ message: 'You joined the course group successfully.' });
}

async function getGroupMessages(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(req.params.groupId, 'group');

  const membership = await pool.query(
    `SELECT 1 FROM group_members
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId]
  );

  if (membership.rows.length === 0) {
    throw httpError(403, 'You must join this group first.');
  }

  // Find an available student-name column without assuming its name.
  const columns = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'users'`
  );

  const available = columns.rows.map(row => row.column_name);
  const nameColumn = ['name', 'full_name', 'username', 'email']
    .find(column => available.includes(column));

  const senderExpression = nameColumn
    ? `COALESCE(u."${nameColumn}", 'Student')`
    : `'Student ' || gm.sender_id::TEXT`;

  const result = await pool.query(
    `SELECT
       gm.id,
       gm.group_id,
       gm.sender_id,
       ${senderExpression} AS sender_name,
       gm.content,
       gm.material_id,
       m.title AS material_title,
       m.original_name AS material_file_name,
       gm.created_at
     FROM group_messages gm
     JOIN users u ON u.id = gm.sender_id
     LEFT JOIN materials m ON m.id = gm.material_id
     WHERE gm.group_id = $1
     ORDER BY gm.created_at ASC, gm.id ASC`,
    [groupId]
  );

  res.json(result.rows);
}

async function sendGroupMessage(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(req.params.groupId, 'group');

  const content = readMessage((req.body || {}).content);
  const rawMaterialId = (req.body || {}).material_id;

  let materialId = null;

  if (rawMaterialId !== undefined && rawMaterialId !== null && rawMaterialId !== '') {
    materialId = parseId(String(rawMaterialId), 'material');
  }

  if (!content && !materialId) {
    throw httpError(400, 'Write a message or select a course material.');
  }

  const membership = await pool.query(
    `SELECT cg.course_id
     FROM course_groups cg
     JOIN group_members gm ON gm.group_id = cg.id
     WHERE cg.id = $1 AND gm.user_id = $2`,
    [groupId, userId]
  );

  if (membership.rows.length === 0) {
    throw httpError(403, 'You must join this group before sending messages.');
  }

  if (materialId) {
    const material = await pool.query(
      `SELECT id FROM materials
       WHERE id = $1 AND course_id = $2`,
      [materialId, membership.rows[0].course_id]
    );

    if (material.rows.length === 0) {
      throw httpError(400, 'This material does not belong to this course.');
    }
  }

  const result = await pool.query(
    `INSERT INTO group_messages
       (group_id, sender_id, content, material_id)
     VALUES ($1, $2, $3, $4)
     RETURNING id, group_id, sender_id, content, material_id, created_at`,
    [groupId, userId, content, materialId]
  );

  res.status(201).json(result.rows[0]);
}

module.exports = {
  getCourseGroup,
  createCourseGroup,
  joinCourseGroup,
  getGroupMessages,
  sendGroupMessage
};
