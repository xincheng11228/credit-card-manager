import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bank TEXT NOT NULL,
  name TEXT NOT NULL,
  last4 TEXT,
  network TEXT NOT NULL DEFAULT '银联',
  billing_day INTEGER,
  due_day INTEGER,
  credit_limit REAL NOT NULL DEFAULT 0,
  annual_fee REAL NOT NULL DEFAULT 0,
  waiver_type TEXT NOT NULL DEFAULT 'none',
  waiver_amount REAL,
  waiver_count INTEGER,
  waiver_period TEXT NOT NULL DEFAULT 'calendar',
  open_date TEXT,
  notes TEXT,
  image_path TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  occurred_on TEXT NOT NULL,
  note TEXT,
  import_source TEXT,
  import_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_transactions_card_date
  ON transactions (card_id, occurred_on);

CREATE TABLE IF NOT EXISTS benefits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '其他',
  description TEXT,
  valid_until TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE INDEX IF NOT EXISTS idx_benefits_card ON benefits (card_id);

CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bank TEXT NOT NULL,
  card_name TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '其他',
  summary TEXT,
  valid_from TEXT,
  valid_until TEXT,
  source_url TEXT,
  source_title TEXT,
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'pending',
  fingerprint TEXT NOT NULL UNIQUE,
  discovered_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  decided_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_offers_status
  ON offers (status, discovered_at DESC);

CREATE TABLE IF NOT EXISTS research_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  status TEXT NOT NULL DEFAULT 'idle',
  last_run_at TEXT,
  last_finished_at TEXT,
  last_error TEXT,
  last_summary TEXT
);

INSERT OR IGNORE INTO research_state (id, status) VALUES (1, 'idle');

CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  smtp_host TEXT NOT NULL DEFAULT 'smtp.qq.com',
  smtp_port INTEGER NOT NULL DEFAULT 465,
  smtp_secure INTEGER NOT NULL DEFAULT 1,
  smtp_user TEXT,
  smtp_pass TEXT,
  mail_to TEXT,
  bark_key TEXT,
  deepseek_api_key TEXT,
  reminder_days TEXT NOT NULL DEFAULT '3,1',
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

INSERT OR IGNORE INTO app_settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS reminder_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  card_id INTEGER NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
  due_date TEXT NOT NULL,
  days_before INTEGER NOT NULL,
  channel TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE (card_id, due_date, days_before, channel)
);
`;

const globalForDb = globalThis as unknown as {
  __creditCardDb?: DatabaseSync;
};

function ensureCardImageColumn(db: DatabaseSync) {
  const columns = db
    .prepare("PRAGMA table_info(cards)")
    .all() as unknown as { name: string }[];
  if (!columns.some((column) => column.name === "image_path")) {
    db.exec("ALTER TABLE cards ADD COLUMN image_path TEXT");
  }
}

function ensureTransactionImportColumns(db: DatabaseSync) {
  const columns = db
    .prepare("PRAGMA table_info(transactions)")
    .all() as unknown as { name: string }[];
  const names = new Set(columns.map((column) => column.name));
  if (!names.has("import_source")) {
    db.exec("ALTER TABLE transactions ADD COLUMN import_source TEXT");
  }
  if (!names.has("import_key")) {
    db.exec("ALTER TABLE transactions ADD COLUMN import_key TEXT");
  }
  db.exec(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_import_key
       ON transactions (import_key)
     WHERE import_key IS NOT NULL`,
  );
}

function ensureSettingsColumns(db: DatabaseSync) {
  const columns = db
    .prepare("PRAGMA table_info(app_settings)")
    .all() as unknown as { name: string }[];
  if (!columns.some((column) => column.name === "deepseek_api_key")) {
    db.exec("ALTER TABLE app_settings ADD COLUMN deepseek_api_key TEXT");
  }
}

function ensureSchema(db: DatabaseSync) {
  db.exec(SCHEMA);
  ensureCardImageColumn(db);
  ensureTransactionImportColumns(db);
  ensureSettingsColumns(db);
}

// Reset on module reload (dev HMR) so schema changes are applied to the
// existing connection; in production the module is evaluated once.
let schemaEnsured = false;

export function getDb(): DatabaseSync {
  if (globalForDb.__creditCardDb) {
    if (!schemaEnsured) {
      ensureSchema(globalForDb.__creditCardDb);
      schemaEnsured = true;
    }
    return globalForDb.__creditCardDb;
  }

  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });

  const db = new DatabaseSync(path.join(dataDir, "credit-cards.db"));
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  ensureSchema(db);

  schemaEnsured = true;
  globalForDb.__creditCardDb = db;
  return db;
}
