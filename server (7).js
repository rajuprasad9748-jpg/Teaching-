const express = require('express');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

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
  ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1')
    ? false
    : { rejectUnauthorized: false },
});

app.use(express.json());
app.use(express.static(__dirname));

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(100) UNIQUE NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      password_hash TEXT NOT NULL,
      role VARCHAR(30) NOT NULL DEFAULT 'staff',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  console.log('Database schema ready.');
}

function getSecret() {
  return JWT_SECRET || 'temporary-fallback-secret-change-me';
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

// Health check
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ ok: true, database: 'connected' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Database connection failed' });
  }
});

// Check if admin is already initialized
app.get('/api/setup-status', async (req, res) => {
  try {
    const result = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    return res.json({ initialized: result.rows.length > 0 });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to check setup status' });
  }
});

// Initial Admin Setup (only when no admin exists)
app.post('/api/setup', async (req, res) => {
  try {
    const { setupKey, username, fullName, password } = req.body;

    if (!SETUP_KEY || setupKey !== SETUP_KEY) {
      return res.status(403).json({ error: 'Invalid setup key' });
    }

    if (!username || !fullName || !password || password.length < 12) {
      return res.status(400).json({
        error: 'Username, full name, and password (12+ characters) are required',
      });
    }

    const existingAdmin = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (existingAdmin.rows.length > 0) {
      return res.status(400).json({ error: 'Admin already initialized' });
    }

    const cleanUsername = username.trim();
    const passwordHash = await bcrypt.hash(password, 12);

    const insertRes = await pool.query(
      `INSERT INTO users (username, full_name, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       RETURNING id, username, full_name, role`,
      [cleanUsername, fullName.trim(), passwordHash]
    );

    const adminUser = insertRes.rows[0];
    const token = jwt.sign(
      { id: adminUser.id, username: adminUser.username, role: adminUser.role },
      getSecret(),
      { expiresIn: '7d' }
    );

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

// Login route
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const result = await pool.query(
      'SELECT id, username, full_name, password_hash, role FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1',
      [username.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid login' });
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid login' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      getSecret(),
      { expiresIn: '7d' }
    );

    return res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

// Current logged-in user
app.get('/api/me', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, username, full_name, role FROM users WHERE id = $1',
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

// Serve frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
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
