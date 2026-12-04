import express from 'express';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 10000;

const DATABASE_URL = process.env.DATABASE_URL;
const JWT_SECRET = process.env.JWT_SECRET;
const SETUP_KEY = process.env.SETUP_KEY;

if (!DATABASE_URL) {
  console.error('DATABASE_URL is missing in Render environment variables.');
  process.exit(1);
}

if (!JWT_SECRET || JWT_SECRET.length < 16) {
  console.warn('Set a long random JWT_SECRET in Render environment variables.');
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl:
    DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1')
      ? false
      : { rejectUnauthorized: false },
});

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function initDatabase() {
  await pool.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      role TEXT NOT NULL CHECK(role IN ('admin','manager','staff','teacher','student')),
      username TEXT UNIQUE NOT NULL,
      email TEXT,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      dob DATE,
      country TEXT,
      state TEXT,
      mobile TEXT,
      institute TEXT,
      board_university TEXT,
      class_name TEXT,
      profile JSONB NOT NULL DEFAULT '{}'::jsonb,
      manager_id UUID REFERENCES users(id) ON DELETE SET NULL,
      staff_id UUID REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','blocked')),
      registration_complete BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS permissions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permission_key TEXT NOT NULL,
      allowed BOOLEAN NOT NULL DEFAULT FALSE,
      UNIQUE(user_id, permission_key)
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS subjects (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chapters (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chapter_details (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      chapter_id UUID NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
      owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      board TEXT,
      class_name TEXT,
      subject TEXT,
      source_text TEXT,
      lesson_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      file_name TEXT,
      file_url TEXT,
      published BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id BIGSERIAL PRIMARY KEY,
      actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      target_id UUID,
      details JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  console.log('Database schema ready.');
}

function getSecret() {
  return JWT_SECRET || 'temporary-fallback-secret-change-me';
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    getSecret(),
    { expiresIn: '7d' }
  );
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    req.user = jwt.verify(token, getSecret());
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

async function logAudit(actorId, action, targetId = null, details = {}) {
  try {
    await pool.query(
      'INSERT INTO audit_logs (actor_id, action, target_id, details) VALUES ($1, $2, $3, $4)',
      [actorId || null, action, targetId || null, JSON.stringify(details)]
    );
  } catch (err) {
    console.warn('Audit log failed:', err.message);
  }
}

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ ok: true, database: 'connected' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Database connection failed' });
  }
});

app.get('/api/setup-status', async (req, res) => {
  try {
    const result = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    return res.json({ initialized: result.rows.length > 0 });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to check setup status' });
  }
});

// Temporary setup bypass so initial admin can be created cleanly; re-enable SETUP_KEY check after setup
app.post('/api/setup', async (req, res) => {
  try {
    const username = (req.body?.username || '').trim();
    const fullName = (req.body?.fullName || req.body?.full_name || '').trim();
    const password = req.body?.password || '';

    if (!username || !fullName || !password || password.length < 12) {
      return res.status(400).json({
        error: 'Username, full name, and password (12+ characters) are required',
      });
    }

    const existingAdmin = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (existingAdmin.rows.length > 0) {
      return res.status(400).json({ error: 'Admin already initialized' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const insertRes = await pool.query(
      `INSERT INTO users (username, full_name, password_hash, role, status, registration_complete)
       VALUES ($1, $2, $3, 'admin', 'active', TRUE)
       RETURNING id, username, full_name, role, status, registration_complete`,
      [username, fullName, passwordHash]
    );

    const adminUser = insertRes.rows[0];
    const token = signToken(adminUser);
    await logAudit(adminUser.id, 'ADMIN_SETUP', adminUser.id, { username: adminUser.username });

    return res.status(201).json({
      message: 'Admin created successfully',
      token,
      user: adminUser,
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Username already exists' });
    }
    console.error('Setup error:', err);
    return res.status(500).json({ error: 'Failed to create admin' });
  }
});

async function handleLogin(req, res) {
  try {
    const username = (req.body?.username || '').trim();
    const password = req.body?.password || '';
    const requestedRole = (req.body?.role || '').trim().toLowerCase();

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const result = await pool.query(
      `SELECT id, username, full_name, password_hash, role, status, registration_complete
       FROM users
       WHERE LOWER(username) = LOWER($1)
       LIMIT 1`,
      [username]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const user = result.rows[0];

    if (user.status && user.status !== 'active') {
      return res.status(403).json({ error: `Account is ${user.status}. Contact admin.` });
    }

    if (requestedRole && user.role !== requestedRole) {
      return res.status(403).json({
        error: `This account belongs to '${user.role}', not '${requestedRole}'.`,
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const token = signToken(user);
    await logAudit(user.id, 'USER_LOGIN', user.id, { role: user.role });

    return res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
        status: user.status,
        registration_complete: user.registration_complete,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed on server' });
  }
}

app.post('/api/login', handleLogin);
app.post('/api/auth/login', handleLogin);

app.get('/api/me', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, username, full_name, email, role, status, registration_complete,
              dob, country, state, mobile, institute, board_university, class_name
       FROM users WHERE id = $1`,
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load profile' });
  }
});

app.get('/api/dashboard', authMiddleware, async (req, res) => {
  try {
    const countQuery = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE role = 'student')::int AS student,
        COUNT(*) FILTER (WHERE role = 'teacher')::int AS teacher,
        COUNT(*) FILTER (WHERE role = 'manager')::int AS manager,
        COUNT(*) FILTER (WHERE role = 'staff')::int AS staff
      FROM users
    `);
    return res.json({ counts: countQuery.rows[0] || {} });
  } catch (err) {
    console.error('Dashboard error:', err);
    return res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

app.post('/api/profile/complete', authMiddleware, async (req, res) => {
  try {
    const {
      full_name,
      dob,
      email,
      country,
      state,
      mobile,
      institute,
      board_university,
      class_name,
    } = req.body || {};

    const upd = await pool.query(
      `UPDATE users
       SET full_name = COALESCE(NULLIF($1, ''), full_name),
           dob = NULLIF($2, '')::date,
           email = NULLIF($3, ''),
           country = NULLIF($4, ''),
           state = NULLIF($5, ''),
           mobile = NULLIF($6, ''),
           institute = NULLIF($7, ''),
           board_university = NULLIF($8, ''),
           class_name = NULLIF($9, ''),
           registration_complete = TRUE,
           updated_at = NOW()
       WHERE id = $10
       RETURNING id, username, full_name, email, role, status, registration_complete,
                 dob, country, state, mobile, institute, board_university, class_name`,
      [
        (full_name || '').trim(),
        (dob || '').trim(),
        (email || '').trim(),
        (country || '').trim(),
        (state || '').trim(),
        (mobile || '').trim(),
        (institute || '').trim(),
        (board_university || '').trim(),
        (class_name || '').trim(),
        req.user.id,
      ]
    );

    if (upd.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json({ user: upd.rows[0] });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ error: 'Failed to save profile' });
  }
});

app.get('/api/people/:kind', authMiddleware, async (req, res) => {
  try {
    const singularMap = {
      students: 'student',
      teachers: 'teacher',
      managers: 'manager',
      staff: 'staff',
    };
    const roleFilter = singularMap[(req.params.kind || '').toLowerCase()];
    if (!roleFilter) {
      return res.status(400).json({ error: 'Invalid category' });
    }

    const rows = await pool.query(
      `SELECT id, username, full_name, email, role, status, country, state, mobile
       FROM users
       WHERE role = $1
       ORDER BY created_at DESC`,
      [roleFilter]
    );
    return res.json({ people: rows.rows });
  } catch (err) {
    console.error('People list error:', err);
    return res.status(500).json({ error: 'Failed to load records' });
  }
});

app.delete('/api/people/:id', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    await pool.query('DELETE FROM users WHERE id = $1', [req.params.id]);
    await logAudit(req.user.id, 'DELETE_USER', null, { deleted_id: req.params.id });
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete user error:', err);
    return res.status(500).json({ error: 'Failed to delete user' });
  }
});

app.get('/api/subjects', authMiddleware, async (req, res) => {
  try {
    const rows = await pool.query(
      'SELECT id, title, owner_id, created_at FROM subjects ORDER BY created_at DESC'
    );
    return res.json({ subjects: rows.rows });
  } catch (err) {
    console.error('Subjects get error:', err);
    return res.status(500).json({ error: 'Failed to load subjects' });
  }
});

app.post('/api/subjects', authMiddleware, async (req, res) => {
  try {
    const title = (req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Subject title is required' });
    }
    const ins = await pool.query(
      'INSERT INTO subjects (owner_id, title) VALUES ($1, $2) RETURNING id, title, owner_id, created_at',
      [req.user.id, title]
    );
    return res.status(201).json({ subject: ins.rows[0] });
  } catch (err) {
    console.error('Subject create error:', err);
    return res.status(500).json({ error: 'Failed to add subject' });
  }
});

app.patch('/api/subjects/:id', authMiddleware, async (req, res) => {
  try {
    const title = (req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Subject title is required' });
    }
    const upd = await pool.query(
      'UPDATE subjects SET title = $1 WHERE id = $2 RETURNING id, title, owner_id, created_at',
      [title, req.params.id]
    );
    return res.json({ subject: upd.rows[0] });
  } catch (err) {
    console.error('Subject update error:', err);
    return res.status(500).json({ error: 'Failed to update subject' });
  }
});

app.delete('/api/subjects/:id', authMiddleware, async (req, res) => {
  try {
    await pool.query('DELETE FROM subjects WHERE id = $1', [req.params.id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Subject delete error:', err);
    return res.status(500).json({ error: 'Failed to delete subject' });
  }
});

app.get('/api/subjects/:id/chapters', authMiddleware, async (req, res) => {
  try {
    const rows = await pool.query(
      'SELECT id, subject_id, title, created_at FROM chapters WHERE subject_id = $1 ORDER BY created_at DESC',
      [req.params.id]
    );
    return res.json({ chapters: rows.rows });
  } catch (err) {
    console.error('Chapters get error:', err);
    return res.status(500).json({ error: 'Failed to load chapters' });
  }
});

app.post('/api/subjects/:id/chapters', authMiddleware, async (req, res) => {
  try {
    const title = (req.body?.title || '').trim();
    if (!title) {
      return res.status(400).json({ error: 'Chapter title is required' });
    }
    const ins = await pool.query(
      'INSERT INTO chapters (subject_id, owner_id, title) VALUES ($1, $2, $3) RETURNING id, subject_id, title, created_at',
      [req.params.id, req.user.id, title]
    );
    return res.status(201).json({ chapter: ins.rows[0] });
  } catch (err) {
    console.error('Chapter create error:', err);
    return res.status(500).json({ error: 'Failed to add chapter' });
  }
});

app.get('/api/chapters/:id/details', authMiddleware, async (req, res) => {
  try {
    const rows = await pool.query(
      'SELECT id, chapter_id, title, board, class_name, subject, published, created_at FROM chapter_details WHERE chapter_id = $1 ORDER BY created_at DESC',
      [req.params.id]
    );
    return res.json({ details: rows.rows });
  } catch (err) {
    console.error('Chapter details get error:', err);
    return res.status(500).json({ error: 'Failed to load chapter details' });
  }
});

app.delete('/api/chapter-details/:id', authMiddleware, async (req, res) => {
  try {
    await pool.query('DELETE FROM chapter_details WHERE id = $1', [req.params.id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error('Delete chapter detail error:', err);
    return res.status(500).json({ error: 'Failed to delete detail' });
  }
});

app.get('/api/permissions', authMiddleware, async (req, res) => {
  return res.json({
    available: ['manage_students', 'manage_teachers', 'manage_subjects', 'view_audit'],
  });
});

app.put('/api/permissions/:userId', authMiddleware, async (req, res) => {
  try {
    const perms = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
    const allKeys = ['manage_students', 'manage_teachers', 'manage_subjects', 'view_audit'];
    for (const k of allKeys) {
      await pool.query(
        `INSERT INTO permissions (user_id, permission_key, allowed)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, permission_key)
         DO UPDATE SET allowed = EXCLUDED.allowed`,
        [req.params.userId, k, perms.includes(k)]
      );
    }
    return res.json({ ok: true });
  } catch (err) {
    console.error('Permissions save error:', err);
    return res.status(500).json({ error: 'Failed to save permissions' });
  }
});

app.get('/api/audit', authMiddleware, async (req, res) => {
  try {
    const rows = await pool.query(
      'SELECT id, actor_id, action, target_id, details, created_at FROM audit_logs ORDER BY id DESC LIMIT 100'
    );
    return res.json({ logs: rows.rows });
  } catch (err) {
    console.error('Audit log error:', err);
    return res.status(500).json({ error: 'Failed to load audit log' });
  }
});

// TEMPORARY ROUTE: Delete existing admin using SETUP_KEY (Remove after resetting!)
app.post('/api/temp-reset-admin', async (req, res) => {
  try {
    const setupKey = req.body?.setupKey || req.headers['x-setup-key'];
    if (!SETUP_KEY || setupKey !== SETUP_KEY) {
      return res.status(403).json({ error: 'Invalid setup key' });
    }

    const deleted = await pool.query("DELETE FROM users WHERE role = 'admin' RETURNING id, username");
    return res.json({
      ok: true,
      deletedCount: deleted.rowCount,
      deletedAdmins: deleted.rows,
    });
  } catch (err) {
    console.error('Reset admin error:', err);
    return res.status(500).json({ error: 'Failed to reset admin' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Raju Coaching server running on ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Database initialization failed:', err);
    process.exit(1);
  });
