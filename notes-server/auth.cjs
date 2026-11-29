// notes-server/auth.cjs
// Auth routes for the UniCollab landing page: register, login, me, logout.
// Works whether your server.js uses require() or import (that's why it's .cjs).
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COOKIE = "token";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function defaultPool() {
  try { require("dotenv").config(); } catch { /* dotenv is optional here */ }
  const { Pool } = require("pg");
  return new Pool({ connectionString: process.env.DATABASE_URL });
}

function createAuthRouter(pool = defaultPool()) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is missing. Add it to notes-server/.env");

  const router = express.Router();
  const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email });

  const setSession = (res, user) => {
    const token = jwt.sign({ sub: user.id }, secret, { expiresIn: "7d" });
    res.cookie(COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: WEEK_MS,
    });
  };

  // POST /api/auth/register  { name, email, password }
  router.post("/register", async (req, res) => {
    try {
      const name = String(req.body?.name ?? "").trim();
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");

      if (!name) return res.status(400).json({ message: "Enter your full name." });
      if (!EMAIL_RE.test(email)) return res.status(400).json({ message: "Enter a valid university email." });
      if (password.length < 8) return res.status(400).json({ message: "Use at least 8 characters." });

      const exists = await pool.query("SELECT 1 FROM users WHERE email = $1", [email]);
      if (exists.rowCount) return res.status(409).json({ message: "An account with this email already exists." });

      const hash = await bcrypt.hash(password, 10);
      const { rows } = await pool.query(
        "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
        [name, email, hash]
      );
      res.status(201).json({ user: publicUser(rows[0]) });
    } catch (err) {
      if (err.code === "23505") return res.status(409).json({ message: "An account with this email already exists." });
      console.error("register failed:", err);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  // POST /api/auth/login  { email, password }
  router.post("/login", async (req, res) => {
    try {
      const email = String(req.body?.email ?? "").trim().toLowerCase();
      const password = String(req.body?.password ?? "");
      if (!email || !password) return res.status(400).json({ message: "Enter your email and password." });

      const { rows } = await pool.query(
        "SELECT id, name, email, password_hash FROM users WHERE email = $1",
        [email]
      );
      const user = rows[0];
      // same message for "no such user" and "wrong password"
      const ok = user && (await bcrypt.compare(password, user.password_hash));
      if (!ok) return res.status(401).json({ message: "Incorrect email or password." });

      setSession(res, user);
      res.json({ user: publicUser(user) });
    } catch (err) {
      console.error("login failed:", err);
      res.status(500).json({ message: "Something went wrong. Please try again." });
    }
  });

  // GET /api/auth/me  -> the logged-in user (reads the cookie)
  router.get("/me", async (req, res) => {
    try {
      const token = req.cookies?.[COOKIE];
      if (!token) return res.status(401).json({ message: "Not logged in." });
      const { sub } = jwt.verify(token, secret);
      const { rows } = await pool.query("SELECT id, name, email FROM users WHERE id = $1", [sub]);
      if (!rows[0]) return res.status(401).json({ message: "Not logged in." });
      res.json({ user: publicUser(rows[0]) });
    } catch {
      res.status(401).json({ message: "Not logged in." });
    }
  });

  // POST /api/auth/logout
  router.post("/logout", (req, res) => {
    res.clearCookie(COOKIE);
    res.json({ ok: true });
  });

  return router;
}

module.exports = createAuthRouter;