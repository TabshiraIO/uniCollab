-- 01_users_courses.sql
-- Tables for login (users) and for the Course Notes feature (courses and their uploaded materials).
-- Safe to run many times because every statement uses IF NOT EXISTS.
-- Taken from notes-server/schema.sql (branch aorpita), but rewritten by hand:
-- the original is a pg_dump file that pgAdmin cannot run and that fails when
-- the tables already exist.
-- Courses are shared by everybody for now. A user_id column can be added later
-- (ALTER TABLE courses ADD COLUMN user_id INTEGER REFERENCES users(id)).

-- Login accounts (register and login pages). Passwords are stored as bcrypt hashes, never as text.
-- Taken from notes-server/auth.sql (branch aorpita).
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE, -- the server saves it in lower case, so one email = one account
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- If a teammate's database already has an older users table without these two columns,
-- these lines add them. They do nothing when the columns already exist.
ALTER TABLE users ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;

CREATE TABLE IF NOT EXISTS courses (
  id    SERIAL PRIMARY KEY,
  code  VARCHAR(20)  NOT NULL,
  title VARCHAR(150) NOT NULL
);

CREATE TABLE IF NOT EXISTS materials (
  id            SERIAL PRIMARY KEY,
  -- ON DELETE CASCADE: when a course is deleted, its materials rows are deleted too.
  course_id     INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  title         VARCHAR(200) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  -- The random file name used on disk (server/uploads), not the name the student saw.
  stored_name   VARCHAR(255) NOT NULL,
  mime_type     VARCHAR(150) NOT NULL,
  size_bytes    INTEGER,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Speeds up "show the materials of one course, newest first".
CREATE INDEX IF NOT EXISTS idx_materials_course_created
  ON materials (course_id, created_at DESC);
