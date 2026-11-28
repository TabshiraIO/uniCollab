-- 02_pdfs_annotations.sql
-- Tables for the PDF Workspace feature (highlights + the saved highlighted PDF).
-- Safe to run many times because every statement uses IF NOT EXISTS.
-- Written from the queries in controllers/pdfs.js. If the owner of the feature has
-- a different original script, compare the two before running this one.

CREATE TABLE IF NOT EXISTS pdf_highlights (
  id            SERIAL PRIMARY KEY,
  lecture_file  TEXT NOT NULL,
  selected_text TEXT NOT NULL,
  page_number   INTEGER NOT NULL CHECK (page_number >= 1),
  color         TEXT NOT NULL,
  rectangles    JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS highlighted_pdfs (
  id           SERIAL PRIMARY KEY,
  -- UNIQUE is needed: the save query uses ON CONFLICT (lecture_file) to replace the old copy.
  lecture_file TEXT NOT NULL UNIQUE,
  file_name    TEXT NOT NULL,
  pdf_data     BYTEA NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Speeds up "show the highlights of one lecture".
CREATE INDEX IF NOT EXISTS idx_pdf_highlights_lecture_created
  ON pdf_highlights (lecture_file, created_at);
