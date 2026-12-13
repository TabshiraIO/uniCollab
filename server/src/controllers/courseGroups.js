'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../db/pool');

const MAX_ID = 2147483647;
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_MESSAGE_LENGTH = 5000;
const MAX_FILE_NAME_LENGTH = 255;

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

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

function requireUser(req) {
  const userId = req.user?.id;

  if (
    !Number.isSafeInteger(userId) ||
    userId < 1
  ) {
    throw httpError(401, 'Please log in first.');
  }

  return userId;
}

function readMessage(value) {
  if (value === undefined || value === null) {
    return '';
  }

  if (typeof value !== 'string') {
    throw httpError(400, 'Invalid message.');
  }

  const content = value.trim();

  if (content.length > MAX_MESSAGE_LENGTH) {
    throw httpError(
      400,
      `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`
    );
  }

  if (content.includes('\u0000')) {
    throw httpError(400, 'Message contains invalid characters.');
  }

  return content;
}

function safeFileName(value) {
  const original = path.basename(
    String(value || 'attachment')
  );

  return (
    original
      .replace(/[^\w.\- ()]/g, '_')
      .slice(0, MAX_FILE_NAME_LENGTH) || 'attachment'
  );
}

function removeStoredFile(filename) {
  if (!filename) return;

  fs.unlink(
    path.join(UPLOAD_DIR, path.basename(filename)),
    () => {}
  );
}

function getMessageType(value) {
  if (value === 'voice') return 'voice';
  return 'file';
}

async function checkMembership(groupId, userId) {
  const result = await pool.query(
    `SELECT
       cg.id,
       cg.course_id
     FROM course_groups cg
     JOIN group_members gm
       ON gm.group_id = cg.id
     WHERE cg.id = $1
       AND gm.user_id = $2`,
    [groupId, userId]
  );

  if (result.rows.length === 0) {
    throw httpError(
      403,
      'You must join this group first.'
    );
  }

  return result.rows[0];
}

async function getSenderExpression() {
  const result = await pool.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'users'`
  );

  const availableColumns = result.rows.map(
    (row) => row.column_name
  );

  const nameColumn = [
    'name',
    'full_name',
    'username',
    'email',
  ].find((column) => availableColumns.includes(column));

  if (!nameColumn) {
    return "'Student ' || gm.sender_id::TEXT";
  }

  return `COALESCE(u."${nameColumn}"::TEXT, 'Student')`;
}

// GET /api/courses/:courseId/group

async function getCourseGroup(req, res) {
  const userId = requireUser(req);
  const courseId = parseId(
    req.params.courseId,
    'course'
  );

  const result = await pool.query(
    `SELECT
       cg.id,
       cg.course_id,
       cg.created_at,
       EXISTS (
         SELECT 1
         FROM group_members gm
         WHERE gm.group_id = cg.id
           AND gm.user_id = $2
       ) AS is_member,
       (
         SELECT COUNT(*)::INTEGER
         FROM group_members gm
         WHERE gm.group_id = cg.id
       ) AS member_count
     FROM course_groups cg
     WHERE cg.course_id = $1
     LIMIT 1`,
    [courseId, userId]
  );

  if (result.rows.length === 0) {
    return res.json({ exists: false });
  }

  return res.json({
    exists: true,
    group: result.rows[0],
  });
}

// POST /api/courses/:courseId/group

async function createCourseGroup(req, res) {
  const userId = requireUser(req);
  const courseId = parseId(
    req.params.courseId,
    'course'
  );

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

    const groupResult = await client.query(
      `INSERT INTO course_groups
         (course_id, created_by)
       VALUES ($1, $2)
       RETURNING id, course_id, created_at`,
      [courseId, userId]
    );

    const group = groupResult.rows[0];

    await client.query(
      `INSERT INTO group_members
         (group_id, user_id)
       VALUES ($1, $2)`,
      [group.id, userId]
    );

    // Announce notes that were uploaded before this group existed.
    await client.query(
      `INSERT INTO group_messages
         (group_id, sender_id, content, material_id, message_type)
       SELECT
         $1,
         $2,
         'shared a course note: ' || m.title,
         m.id,
         'system'
       FROM materials m
       WHERE m.course_id = $3
       ORDER BY m.created_at ASC, m.id ASC`,
      [group.id, userId, courseId]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      message: 'Course group created successfully.',
      group: {
        ...group,
        is_member: true,
        member_count: 1,
      },
    });
  } catch (error) {
    await client.query('ROLLBACK');

    if (error.code === '23505') {
      throw httpError(
        409,
        'A group already exists for this course. Refresh and join the existing group.'
      );
    }

    throw error;
  } finally {
    client.release();
  }
}

// POST /api/course-groups/:groupId/join

async function joinCourseGroup(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(
    req.params.groupId,
    'group'
  );

  const group = await pool.query(
    'SELECT id FROM course_groups WHERE id = $1',
    [groupId]
  );

  if (group.rows.length === 0) {
    throw httpError(404, 'Course group not found.');
  }

  await pool.query(
    `INSERT INTO group_members
       (group_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (group_id, user_id) DO NOTHING`,
    [groupId, userId]
  );

  return res.json({
    message: 'You joined the course group successfully.',
  });
}

// GET /api/course-groups/:groupId/messages

async function getGroupMessages(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(
    req.params.groupId,
    'group'
  );

  await checkMembership(groupId, userId);

  const senderExpression = await getSenderExpression();

  const result = await pool.query(
    `SELECT
       gm.id,
       gm.group_id,
       gm.sender_id,
       (gm.sender_id = $2) AS is_mine,
       ${senderExpression} AS sender_name,
       gm.content,
       gm.material_id,
       gm.message_type,
       gm.attachment_stored_name,
       gm.attachment_name,
       gm.attachment_mime_type,
       gm.attachment_size_bytes,
       m.title AS material_title,
       m.original_name AS material_file_name,
       gm.created_at
     FROM group_messages gm
     JOIN users u
       ON u.id = gm.sender_id
     LEFT JOIN materials m
       ON m.id = gm.material_id
     WHERE gm.group_id = $1
     ORDER BY gm.created_at ASC, gm.id ASC`,
    [groupId, userId]
  );

  return res.json(result.rows);
}

// POST /api/course-groups/:groupId/messages

async function sendGroupMessage(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(
    req.params.groupId,
    'group'
  );

  const content = readMessage(
    (req.body || {}).content
  );

  const rawMaterialId = (req.body || {}).material_id;
  let materialId = null;

  if (
    rawMaterialId !== undefined &&
    rawMaterialId !== null &&
    rawMaterialId !== ''
  ) {
    materialId = parseId(
      String(rawMaterialId),
      'material'
    );
  }

  if (!content && !materialId) {
    throw httpError(
      400,
      'Write a message or select a course material.'
    );
  }

  const membership = await checkMembership(
    groupId,
    userId
  );

  if (materialId) {
    const material = await pool.query(
      `SELECT id
       FROM materials
       WHERE id = $1
         AND course_id = $2`,
      [materialId, membership.course_id]
    );

    if (material.rows.length === 0) {
      throw httpError(
        400,
        'This material does not belong to this course.'
      );
    }
  }

  const result = await pool.query(
    `INSERT INTO group_messages
       (group_id, sender_id, content, material_id, message_type)
     VALUES ($1, $2, $3, $4, 'text')
     RETURNING
       id,
       group_id,
       sender_id,
       content,
       material_id,
       message_type,
       created_at`,
    [groupId, userId, content, materialId]
  );

  return res.status(201).json(result.rows[0]);
}

// DELETE /api/course-groups/:groupId/messages/:messageId
// Members can delete only messages they sent themselves.
async function deleteGroupMessage(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(req.params.groupId, 'group');
  const messageId = parseId(req.params.messageId, 'message');

  await checkMembership(groupId, userId);

  const result = await pool.query(
    `DELETE FROM group_messages
     WHERE id = $1
       AND group_id = $2
       AND sender_id = $3
       AND message_type <> 'system'
     RETURNING attachment_stored_name`,
    [messageId, groupId, userId]
  );

  if (result.rows.length === 0) {
    throw httpError(404, 'Message not found or you cannot delete it.');
  }

  removeStoredFile(result.rows[0].attachment_stored_name);

  return res.json({ message: 'Message deleted successfully.' });
}

// POST /api/course-groups/:groupId/attachments

async function uploadGroupAttachment(req, res) {
  const userId = requireUser(req);
  const groupId = parseId(
    req.params.groupId,
    'group'
  );

  const file = req.file;

  if (!file) {
    throw httpError(400, 'Please select a file.');
  }

  if (file.size > MAX_FILE_SIZE) {
    throw httpError(
      413,
      'File size cannot exceed 25 MB.'
    );
  }

  await checkMembership(groupId, userId);

  const content = readMessage(
    (req.body || {}).content
  );

  const messageType = getMessageType(
    (req.body || {}).message_type
  );

  const mimeType = String(
    file.mimetype || 'application/octet-stream'
  ).toLowerCase();

  const allowedTypes = [
    'image/',
    'audio/',
    'application/pdf',
    'application/msword',
    'application/vnd.',
    'text/plain',
    'application/zip',
  ];

  const allowed = allowedTypes.some((type) =>
    type.endsWith('/')
      ? mimeType.startsWith(type)
      : mimeType === type || mimeType.startsWith(type)
  );

  // SVG images can contain scripts. Opened directly from our address, a script inside an SVG
  // would run as part of our site, so SVG is not accepted.
  if (!allowed || mimeType === 'image/svg+xml') {
    throw httpError(
      400,
      'This file type is not supported.'
    );
  }

  if (
    messageType === 'voice' &&
    !mimeType.startsWith('audio/')
  ) {
    throw httpError(
      400,
      'A voice message must be an audio file.'
    );
  }

  const originalName = safeFileName(
    file.originalname
  );

  // group_messages has a CHECK requiring non-empty content unless a
  // course material is attached. Attachments use material_id = NULL,
  // so store a readable fallback label when the user sends no caption.
  const attachmentContent = content || (
    messageType === 'voice'
      ? '🎙️ Voice message'
      : `📎 Shared a file: ${originalName}`
  );

  const extension = path.extname(originalName).toLowerCase();

  const storedName =
    `${crypto.randomUUID()}${extension}`;

  const filePath = path.join(
    UPLOAD_DIR,
    storedName
  );

  await fs.promises.writeFile(
    filePath,
    file.buffer
  );

  try {
    const result = await pool.query(
      `INSERT INTO group_messages (
         group_id,
         sender_id,
         content,
         material_id,
         message_type,
         attachment_stored_name,
         attachment_name,
         attachment_mime_type,
         attachment_size_bytes
       )
       VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, $8)
       RETURNING
         id,
         group_id,
         sender_id,
         content,
         material_id,
         message_type,
         attachment_stored_name,
         attachment_name,
         attachment_mime_type,
         attachment_size_bytes,
         created_at`,
      [
        groupId,
        userId,
        attachmentContent,
        messageType,
        storedName,
        originalName,
        mimeType,
        file.size,
      ]
    );

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    removeStoredFile(storedName);
    throw error;
  }
}

// GET /api/course-groups/:groupId/messages/:messageId/file

async function getGroupAttachment(req, res) {
  const userId = requireUser(req);

  const groupId = parseId(
    req.params.groupId,
    'group'
  );

  const messageId = parseId(
    req.params.messageId,
    'message'
  );

  await checkMembership(groupId, userId);

  const result = await pool.query(
    `SELECT
       attachment_stored_name,
       attachment_name,
       attachment_mime_type
     FROM group_messages
     WHERE id = $1
       AND group_id = $2
       AND attachment_stored_name IS NOT NULL`,
    [messageId, groupId]
  );

  if (result.rows.length === 0) {
    throw httpError(404, 'Attachment not found.');
  }

  const attachment = result.rows[0];

  const filePath = path.join(
    UPLOAD_DIR,
    path.basename(attachment.attachment_stored_name)
  );

  try {
    await fs.promises.access(filePath);
  } catch {
    throw httpError(
      404,
      'The attachment file is missing from the server.'
    );
  }

  res.setHeader(
    'Content-Type',
    attachment.attachment_mime_type ||
      'application/octet-stream'
  );

  res.setHeader(
    'X-Content-Type-Options',
    'nosniff'
  );

  res.setHeader(
    'Content-Disposition',
    `inline; filename*=UTF-8''${encodeURIComponent(
      attachment.attachment_name || 'attachment'
    )}`
  );

  return res.sendFile(filePath, (error) => {
    if (error && !res.headersSent) {
      res.status(404).end();
    }
  });
}

module.exports = {
  getCourseGroup,
  createCourseGroup,
  joinCourseGroup,
  getGroupMessages,
  sendGroupMessage,
  deleteGroupMessage,
  uploadGroupAttachment,
  getGroupAttachment,
  MAX_FILE_SIZE,
};