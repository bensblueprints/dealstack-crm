const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

function nativeBindingPath() {
  // Under Electron the Node-ABI binding won't load; use the vendored Electron prebuild.
  if (!process.versions.electron) return null;
  const p = path.join(__dirname, '..', 'vendor', 'better_sqlite3-electron.node');
  return fs.existsSync(p) ? p : null;
}

const DEFAULT_STAGES = [
  { name: 'Lead', position: 0, default_probability: 10, is_won: 0, is_lost: 0 },
  { name: 'Qualified', position: 1, default_probability: 25, is_won: 0, is_lost: 0 },
  { name: 'Proposal', position: 2, default_probability: 50, is_won: 0, is_lost: 0 },
  { name: 'Negotiation', position: 3, default_probability: 75, is_won: 0, is_lost: 0 },
  { name: 'Won', position: 4, default_probability: 100, is_won: 1, is_lost: 0 },
  { name: 'Lost', position: 5, default_probability: 0, is_won: 0, is_lost: 1 }
];

function openDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, 'uploads'), { recursive: true });
  const nativeBinding = nativeBindingPath();
  const db = new Database(path.join(dataDir, 'app.db'), nativeBinding ? { nativeBinding } : {});
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      domain TEXT DEFAULT '',
      size TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT DEFAULT '',
      last_name TEXT DEFAULT '',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      title TEXT DEFAULT '',
      company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);
    CREATE INDEX IF NOT EXISTS idx_contacts_company ON contacts(company_id);

    CREATE TABLE IF NOT EXISTS stages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      position INTEGER NOT NULL DEFAULT 0,
      default_probability INTEGER NOT NULL DEFAULT 10,
      is_won INTEGER NOT NULL DEFAULT 0,
      is_lost INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS deals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      value_cents INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'USD',
      probability INTEGER NOT NULL DEFAULT 10,
      stage_id INTEGER REFERENCES stages(id) ON DELETE SET NULL,
      position REAL NOT NULL DEFAULT 0,
      contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
      company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
      expected_close TEXT DEFAULT NULL,
      lost_reason TEXT DEFAULT NULL,
      stage_changed_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      closed_at TEXT DEFAULT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_deals_stage ON deals(stage_id);
    CREATE INDEX IF NOT EXISTS idx_deals_contact ON deals(contact_id);
    CREATE INDEX IF NOT EXISTS idx_deals_company ON deals(company_id);

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL DEFAULT 'task', -- task | call | meeting
      title TEXT NOT NULL DEFAULT '',
      due_at TEXT DEFAULT NULL,
      done_at TEXT DEFAULT NULL,
      deal_id INTEGER REFERENCES deals(id) ON DELETE CASCADE,
      contact_id INTEGER REFERENCES contacts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_activities_due ON activities(due_at);
    CREATE INDEX IF NOT EXISTS idx_activities_deal ON activities(deal_id);
    CREATE INDEX IF NOT EXISTS idx_activities_contact ON activities(contact_id);

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      body TEXT NOT NULL DEFAULT '',
      entity_type TEXT NOT NULL, -- contact | company | deal
      entity_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_notes_entity ON notes(entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS emails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject TEXT DEFAULT '',
      body_text TEXT DEFAULT '',
      direction TEXT NOT NULL DEFAULT 'out', -- in | out
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      contact_id INTEGER REFERENCES contacts(id) ON DELETE CASCADE,
      deal_id INTEGER REFERENCES deals(id) ON DELETE SET NULL,
      source TEXT NOT NULL DEFAULT 'manual', -- manual | eml
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_emails_contact ON emails(contact_id);
    CREATE INDEX IF NOT EXISTS idx_emails_deal ON emails(deal_id);

    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#8b5cf6'
    );

    CREATE TABLE IF NOT EXISTS taggings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL, -- contact | company | deal
      entity_id INTEGER NOT NULL,
      UNIQUE(tag_id, entity_type, entity_id)
    );
    CREATE INDEX IF NOT EXISTS idx_taggings_entity ON taggings(entity_type, entity_id);

    CREATE TABLE IF NOT EXISTS stage_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
      from_stage INTEGER,
      to_stage INTEGER,
      at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_stage_history_deal ON stage_history(deal_id);
  `);

  // Seed default stages on first run.
  const stageCount = db.prepare('SELECT COUNT(*) AS n FROM stages').get().n;
  if (stageCount === 0) {
    const insert = db.prepare(
      `INSERT INTO stages (name, position, default_probability, is_won, is_lost) VALUES (@name, @position, @default_probability, @is_won, @is_lost)`
    );
    const tx = db.transaction((stages) => stages.forEach((s) => insert.run(s)));
    tx(DEFAULT_STAGES);
  }

  return db;
}

const DEFAULT_SETTINGS = {
  company_name: 'My Company',
  smtp_enabled: '0',
  smtp_host: '',
  smtp_port: '587',
  smtp_user: '',
  smtp_pass: '',
  smtp_from: '',
  daily_digest: '0'
};

function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const out = { ...DEFAULT_SETTINGS };
  for (const r of rows) out[r.key] = r.value;
  return out;
}

function setSettings(db, obj) {
  const stmt = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const tx = db.transaction((entries) => {
    for (const [k, v] of entries) {
      if (k in DEFAULT_SETTINGS) stmt.run(k, String(v ?? ''));
    }
  });
  tx(Object.entries(obj));
}

module.exports = { openDb, getSettings, setSettings, DEFAULT_SETTINGS, DEFAULT_STAGES };
