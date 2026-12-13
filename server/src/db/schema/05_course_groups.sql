-- 05_course_groups.sql
-- Course Group Chat tables and attachment fields.
-- Safe to run repeatedly on a database where these tables already exist.

CREATE TABLE IF NOT EXISTS course_groups (
  id         SERIAL PRIMARY KEY,
  course_id  INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  created_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS group_members (
  id        SERIAL PRIMARY KEY,
  group_id  INTEGER NOT NULL REFERENCES course_groups(id) ON DELETE CASCADE,
  user_id   BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT group_members_group_user_unique UNIQUE (group_id, user_id)
);

CREATE TABLE IF NOT EXISTS group_messages (
  id         BIGSERIAL PRIMARY KEY,
  group_id   INTEGER NOT NULL REFERENCES course_groups(id) ON DELETE CASCADE,
  sender_id  BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content    TEXT NOT NULL,
  material_id INTEGER REFERENCES materials(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  message_type VARCHAR(20) NOT NULL DEFAULT 'text',
  attachment_stored_name TEXT,
  attachment_name VARCHAR(255),
  attachment_mime_type VARCHAR(150),
  attachment_size_bytes BIGINT,
  CONSTRAINT group_messages_has_content_or_material
    CHECK (length(trim(content)) > 0 OR material_id IS NOT NULL),
  CONSTRAINT group_messages_message_type_check
    CHECK (message_type IN ('text', 'voice', 'file', 'system'))
);

-- Add attachment columns for installations created before attachments were added.
ALTER TABLE group_messages
  ADD COLUMN IF NOT EXISTS message_type VARCHAR(20) NOT NULL DEFAULT 'text';
ALTER TABLE group_messages
  ADD COLUMN IF NOT EXISTS attachment_stored_name TEXT;
ALTER TABLE group_messages
  ADD COLUMN IF NOT EXISTS attachment_name VARCHAR(255);
ALTER TABLE group_messages
  ADD COLUMN IF NOT EXISTS attachment_mime_type VARCHAR(150);
ALTER TABLE group_messages
  ADD COLUMN IF NOT EXISTS attachment_size_bytes BIGINT;

-- One group per course and one membership row per student/group.
CREATE UNIQUE INDEX IF NOT EXISTS course_groups_course_id_unique
  ON course_groups(course_id);
CREATE UNIQUE INDEX IF NOT EXISTS group_members_group_user_unique_idx
  ON group_members(group_id, user_id);

CREATE INDEX IF NOT EXISTS idx_group_messages_group_created
  ON group_messages(group_id, created_at, id);

-- Add the message type check only if it is not already present.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'group_messages_message_type_check'
      AND conrelid = 'group_messages'::regclass
  ) THEN
    ALTER TABLE group_messages
      ADD CONSTRAINT group_messages_message_type_check
      CHECK (message_type IN ('text', 'voice', 'file', 'system'));
  END IF;
END $$;
