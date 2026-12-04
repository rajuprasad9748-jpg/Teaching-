CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 role TEXT NOT NULL CHECK(role IN ('admin','manager','staff','teacher','student')),
 username TEXT UNIQUE NOT NULL,
 email TEXT,
 password_hash TEXT NOT NULL,
 full_name TEXT NOT NULL,
 dob DATE, country TEXT, state TEXT, mobile TEXT,
 institute TEXT, board_university TEXT, class_name TEXT,
 profile JSONB NOT NULL DEFAULT '{}'::jsonb,
 manager_id UUID REFERENCES users(id) ON DELETE SET NULL,
 staff_id UUID REFERENCES users(id) ON DELETE SET NULL,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','blocked')),
 registration_complete BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS users_role_geo_idx ON users(role,country,state);
CREATE INDEX IF NOT EXISTS users_manager_idx ON users(manager_id);
CREATE INDEX IF NOT EXISTS users_staff_idx ON users(staff_id);

CREATE TABLE IF NOT EXISTS permissions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 permission_key TEXT NOT NULL,
 allowed BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE(user_id,permission_key)
);
CREATE TABLE IF NOT EXISTS subjects (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS chapters (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS chapter_details (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
 owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title TEXT NOT NULL, board TEXT, class_name TEXT, subject TEXT,
 source_text TEXT, lesson_json JSONB NOT NULL DEFAULT '{}'::jsonb,
 file_name TEXT, file_url TEXT, published BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id BIGSERIAL PRIMARY KEY, actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
 action TEXT NOT NULL, target_id UUID, details JSONB DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ DEFAULT NOW()
);
