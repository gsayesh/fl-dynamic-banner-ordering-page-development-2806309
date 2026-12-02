-- Banner ordering page - SQLite schema (zero-setup local trial; production uses schema.mysql.sql).

CREATE TABLE IF NOT EXISTS bnr_settings (
  name TEXT NOT NULL PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bnr_materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  rate_per_sqm TEXT NOT NULL DEFAULT '0.00',
  max_width_cm INTEGER NULL,
  max_height_cm INTEGER NULL,
  texture TEXT NOT NULL DEFAULT 'gloss',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bnr_finishings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  charge_type TEXT NOT NULL DEFAULT 'per_metre',
  amount TEXT NOT NULL DEFAULT '0.00',
  edges TEXT NOT NULL DEFAULT 'all',
  spacing_cm INTEGER NULL,
  style TEXT NOT NULL DEFAULT 'none',
  is_default INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bnr_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_ref TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'new',
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_notes TEXT NULL,
  width_mm INTEGER NOT NULL,
  height_mm INTEGER NOT NULL,
  unit TEXT NOT NULL DEFAULT 'cm',
  quantity INTEGER NOT NULL DEFAULT 1,
  material_id INTEGER NULL,
  material_name TEXT NOT NULL,
  finishing_summary TEXT NOT NULL DEFAULT '',
  artwork_mode TEXT NOT NULL DEFAULT 'file',
  artwork_notes TEXT NULL,
  unit_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  quote_json TEXT NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS bnr_orders_created ON bnr_orders (created_at);

CREATE TABLE IF NOT EXISTS bnr_order_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  width_px INTEGER NULL,
  height_px INTEGER NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS bnr_order_files_order ON bnr_order_files (order_id);

CREATE TABLE IF NOT EXISTS bnr_admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_login_at TEXT NULL
);

CREATE TABLE IF NOT EXISTS bnr_login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_address TEXT NOT NULL,
  attempted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS bnr_login_attempts_ip ON bnr_login_attempts (ip_address, attempted_at);
