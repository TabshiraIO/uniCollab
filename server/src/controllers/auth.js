'use strict';

// server/src/controllers/auth.js
// The functions behind /api/auth: register, login, me, logout.
// Moved from notes-server/auth.cjs (branch aorpita). The same rules (hashed passwords,
// same message for "no such user" and "wrong password"), but errors are thrown and handled
// in one place (routes/auth.js) and use the project's { error } answer shape.

const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { isConfigured, setLoginCookie, clearLoginCookie, readUserId } = require('../services/auth');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72; // bcrypt only uses the first 72 bytes, so longer passwords are refused

// Used when the email does not exist, so "no such user" takes as long as "wrong password".
// Otherwise an attacker could measure the time to find out which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  error.expose = true;
  return error;
}

// Login needs JWT_SECRET. Without it the rest of the server still works.
function requireConfigured() {
  if (!isConfigured()) throw httpError(503, 'Login is not set up on the server yet.');
}

function publicUser(row) {
  return { id: row.id, name: row.name, email: row.email };
}

function readText(value) {
  return typeof value === 'string' ? value : '';
}

// POST /api/auth/register   body: { name, email, password }
async function register(req, res) {
  requireConfigured();
  const body = req.body || {};
  const name = readText(body.name).trim();
  const email = readText(body.email).trim().toLowerCase();
  const password = readText(body.password);

  if (!name) throw httpError(400, 'Enter your full name.');
  if (name.length > MAX_NAME_LENGTH) throw httpError(400, 'That name is too long.');
  if (!EMAIL_RE.test(email) || email.length > MAX_EMAIL_LENGTH) {
    throw httpError(400, 'Enter a valid university email.');
  }
  if (password.length < MIN_PASSWORD_LENGTH) throw httpError(400, 'Use at least 8 characters.');
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw httpError(400, 'That password is too long (maximum 72 characters).');
  }

  const exists = await pool.query('SELECT 1 FROM users WHERE email = $1', [email]);
  if (exists.rowCount > 0) throw httpError(409, 'An account with this email already exists.');

  const hash = await bcrypt.hash(password, 10);
  try {
    const result = await pool.query(
      'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email',
      [name, email, hash]
    );
    res.status(201).json({ user: publicUser(result.rows[0]) });
  } catch (error) {
    // 23505 = unique violation: two people registered the same email at the same moment.
    if (error.code === '23505') throw httpError(409, 'An account with this email already exists.');
    throw error;
  }
}

// POST /api/auth/login   body: { email, password }
async function login(req, res) {
  requireConfigured();
  const body = req.body || {};
  const email = readText(body.email).trim().toLowerCase();
  const password = readText(body.password);
  if (!email || !password) throw httpError(400, 'Enter your email and password.');

  const result = await pool.query(
    'SELECT id, name, email, password_hash FROM users WHERE email = $1',
    [email]
  );
  const user = result.rows[0];
  const hasHash = Boolean(user && user.password_hash);

  const matches = await bcrypt.compare(password, hasHash ? user.password_hash : DUMMY_HASH);
  if (!hasHash || !matches) throw httpError(401, 'Incorrect email or password.');

  setLoginCookie(res, user.id);
  res.json({ user: publicUser(user) });
}

// GET /api/auth/me  -> the logged-in user, or 401
async function me(req, res) {
  const id = readUserId(req);
  if (!id) throw httpError(401, 'Not logged in.');

  const result = await pool.query('SELECT id, name, email FROM users WHERE id = $1', [id]);
  if (result.rows.length === 0) {
    clearLoginCookie(res); // the account was deleted, so the old cookie is useless
    throw httpError(401, 'Not logged in.');
  }
  res.json({ user: publicUser(result.rows[0]) });
}

// POST /api/auth/logout
function logout(req, res) {
  clearLoginCookie(res);
  res.json({ ok: true });
}

module.exports = { register, login, me, logout };
