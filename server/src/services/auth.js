'use strict';

// server/src/services/auth.js
// Small helpers for login: sign and read the login cookie, and the attachUser middleware.
// Moved from notes-server/auth.cjs (branch aorpita). The login is a JSON Web Token (JWT)
// stored in an httpOnly cookie, so JavaScript in the browser cannot read it.

const jwt = require('jsonwebtoken');

const COOKIE_NAME = 'token';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MIN_SECRET_LENGTH = 32;

// Read the secret at call time (not at import time), so a changed .env works after a restart.
// A short secret is easy to guess, so we treat it like a missing one.
function getSecret() {
  const secret = process.env.JWT_SECRET;
  return typeof secret === 'string' && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

function isConfigured() {
  return getSecret() !== null;
}

if (!isConfigured()) {
  console.warn(
    '[auth] JWT_SECRET is missing or shorter than 32 characters, so login is switched off. ' +
      'Create one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))" ' +
      'and put it in server/.env as JWT_SECRET=...'
  );
}

// The same options are used to set and to clear the cookie (clearing needs matching options).
function cookieOptions() {
  return {
    httpOnly: true, // not readable from JavaScript, which protects the token from XSS
    sameSite: 'lax', // the cookie is not sent with requests started by other websites
    secure: process.env.NODE_ENV === 'production', // HTTPS only in production
  };
}

function setLoginCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, getSecret(), {
    algorithm: 'HS256',
    expiresIn: '7d',
  });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: WEEK_MS });
}

function clearLoginCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

// Returns the logged-in user's id, or null (no cookie, bad token, expired token, no secret).
function readUserId(req) {
  const secret = getSecret();
  const token = req.cookies && req.cookies[COOKIE_NAME];
  if (!secret || !token) return null;
  try {
    // Only HS256 is accepted, so nobody can sneak in a token signed another way.
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    const id = Number(payload.sub);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch (error) {
    return null;
  }
}

// Express middleware: if the browser sent a valid login cookie, set req.user = { id }.
// It never blocks a request. controllers/chats.js already uses req.user.id when it exists
// (and falls back to DEV_USER_ID when it does not).
function attachUser(req, res, next) {
  const id = readUserId(req);
  if (id) req.user = { id };
  next();
}

module.exports = { isConfigured, setLoginCookie, clearLoginCookie, readUserId, attachUser };
