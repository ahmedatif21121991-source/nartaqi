const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(path.join(DATA_DIR, 'voice'), { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'nartaqi.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  pass_hash TEXT NOT NULL, salt TEXT NOT NULL,
  display_name TEXT NOT NULL,
  state TEXT NOT NULL, locality TEXT NOT NULL,
  is_admin INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS office_holders (
  office_id TEXT PRIMARY KEY, user_id INTEGER UNIQUE NOT NULL, since INTEGER NOT NULL, term_end INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS elections (
  id INTEGER PRIMARY KEY AUTOINCREMENT, office_id TEXT NOT NULL,
  opens_at INTEGER NOT NULL, closes_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'open', winner_id INTEGER
);
CREATE TABLE IF NOT EXISTS candidates (
  election_id INTEGER NOT NULL, user_id INTEGER NOT NULL, platform TEXT, created_at INTEGER NOT NULL,
  PRIMARY KEY (election_id, user_id)
);
CREATE TABLE IF NOT EXISTS votes (
  election_id INTEGER NOT NULL, voter_id INTEGER NOT NULL, candidate_id INTEGER NOT NULL,
  PRIMARY KEY (election_id, voter_id)
);
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, scope TEXT, name TEXT NOT NULL, topic TEXT,
  owner_id INTEGER, is_open INTEGER DEFAULT 1, max_members INTEGER DEFAULT 10,
  locked INTEGER DEFAULT 0, pinned_msg_id INTEGER, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS room_members (room_id TEXT NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (room_id, user_id));
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL, user_id INTEGER,
  kind TEXT NOT NULL, body TEXT, audio TEXT, duration REAL, ref_id INTEGER,
  deleted INTEGER DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_msg_room ON messages(room_id, id);
CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, sector TEXT NOT NULL,
  summary TEXT, body TEXT NOT NULL, author_id INTEGER NOT NULL,
  state TEXT NOT NULL, locality TEXT NOT NULL, source_room TEXT,
  status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS result_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, result_id INTEGER NOT NULL, user_id INTEGER,
  action TEXT NOT NULL, office_title TEXT, note TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS result_comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT, result_id INTEGER NOT NULL, user_id INTEGER NOT NULL,
  body TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS result_support (result_id INTEGER NOT NULL, user_id INTEGER NOT NULL, PRIMARY KEY (result_id, user_id));
`);

// ترقيات الجداول للإصدارات الأحدث
for (const sql of [
  `ALTER TABLE results ADD COLUMN impl_level TEXT`,
  `ALTER TABLE users ADD COLUMN banned INTEGER DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN deleted INTEGER DEFAULT 0`,
  `ALTER TABLE results ADD COLUMN cost REAL`,
  `ALTER TABLE users ADD COLUMN invite_code TEXT`,
  `ALTER TABLE users ADD COLUMN invited_by INTEGER`,
  `ALTER TABLE users ADD COLUMN device_id TEXT`,
  `ALTER TABLE votes ADD COLUMN device_id TEXT`,
  `ALTER TABLE users ADD COLUMN email TEXT`,
  `ALTER TABLE users ADD COLUMN google_sub TEXT`,
]) { try { db.exec(sql); } catch (e) { /* العمود موجود */ } }
db.exec(`
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id INTEGER NOT NULL, kind TEXT NOT NULL, target_id TEXT NOT NULL,
  target_user INTEGER, reason TEXT, status TEXT NOT NULL DEFAULT 'open', resolved_by INTEGER, resolution TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, blocked_id));
CREATE TABLE IF NOT EXISTS banned_words (word TEXT PRIMARY KEY, level TEXT NOT NULL DEFAULT 'mask', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mod_strikes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, word TEXT, level TEXT, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS budgets (scope TEXT PRIMARY KEY, balance REAL NOT NULL, spent REAL NOT NULL DEFAULT 0, received REAL NOT NULL DEFAULT 0, last_alloc INTEGER NOT NULL, last_decay INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS budget_tx (id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL, amount REAL NOT NULL, kind TEXT NOT NULL, note TEXT, result_id INTEGER, user_id INTEGER, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tx_scope ON budget_tx(scope, id);
CREATE TABLE IF NOT EXISTS indicators (state TEXT NOT NULL, key TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (state, key));
CREATE TABLE IF NOT EXISTS polls (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL, creator_id INTEGER NOT NULL, question TEXT NOT NULL, options TEXT NOT NULL, closes_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS poll_votes (poll_id INTEGER NOT NULL, user_id INTEGER NOT NULL, option INTEGER NOT NULL, PRIMARY KEY (poll_id, user_id));
CREATE TABLE IF NOT EXISTS dm_public (room_id TEXT NOT NULL, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (room_id, user_id));
CREATE TABLE IF NOT EXISTS laws (
  id INTEGER PRIMARY KEY AUTOINCREMENT, level TEXT NOT NULL, scope TEXT NOT NULL, number INTEGER NOT NULL, year INTEGER NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL, issuer_id INTEGER, issuer_title TEXT, status TEXT NOT NULL DEFAULT 'active',
  repealed_by INTEGER, repeal_note TEXT, repealed_at INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_laws_scope ON laws(level, scope);
CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL);
`);
db.exec(`CREATE TABLE IF NOT EXISTS room_reads (room_id TEXT NOT NULL, user_id INTEGER NOT NULL, last_id INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (room_id, user_id));`);

db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_invite ON users(invite_code)`);
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_email ON users(email COLLATE NOCASE)`);
db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_gsub ON users(google_sub)`);
const q = (sql) => db.prepare(sql);
module.exports = { db, q, DATA_DIR };
