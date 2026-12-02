-- Banner ordering page - MySQL 5.7+ / MariaDB 10.3+ schema.
-- install.php runs this for you. To do it by hand instead, import this file in phpMyAdmin.
-- All tables start with bnr_ so they never collide with the tables of your existing site.

CREATE TABLE IF NOT EXISTS bnr_settings (
  name VARCHAR(64) NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per material. rate_per_sqm is the price of one square metre.
CREATE TABLE IF NOT EXISTS bnr_materials (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  rate_per_sqm DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  max_width_cm INT UNSIGNED NULL,
  max_height_cm INT UNSIGNED NULL,
  texture VARCHAR(16) NOT NULL DEFAULT 'gloss',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per finishing option.
-- charge_type: flat | per_sqm | per_metre | per_piece      edges: all | top_bottom | left_right | top | corners
CREATE TABLE IF NOT EXISTS bnr_finishings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  charge_type VARCHAR(16) NOT NULL DEFAULT 'per_metre',
  amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  edges VARCHAR(16) NOT NULL DEFAULT 'all',
  spacing_cm INT UNSIGNED NULL,
  style VARCHAR(16) NOT NULL DEFAULT 'none',
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- quote_json keeps the full price breakdown exactly as it was charged.
CREATE TABLE IF NOT EXISTS bnr_orders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_ref VARCHAR(20) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'new',
  customer_name VARCHAR(120) NOT NULL,
  customer_email VARCHAR(190) NOT NULL,
  customer_phone VARCHAR(40) NOT NULL DEFAULT '',
  customer_notes TEXT NULL,
  width_mm INT UNSIGNED NOT NULL,
  height_mm INT UNSIGNED NOT NULL,
  unit VARCHAR(4) NOT NULL DEFAULT 'cm',
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  material_id INT UNSIGNED NULL,
  material_name VARCHAR(120) NOT NULL,
  finishing_summary VARCHAR(255) NOT NULL DEFAULT '',
  artwork_mode VARCHAR(8) NOT NULL DEFAULT 'file',
  artwork_notes TEXT NULL,
  unit_cents BIGINT UNSIGNED NOT NULL,
  total_cents BIGINT UNSIGNED NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  quote_json TEXT NOT NULL,
  ip_address VARCHAR(45) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY bnr_orders_ref (order_ref),
  KEY bnr_orders_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bnr_order_files (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id INT UNSIGNED NOT NULL,
  original_name VARCHAR(190) NOT NULL,
  stored_name VARCHAR(120) NOT NULL,
  mime VARCHAR(100) NOT NULL DEFAULT '',
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  width_px INT UNSIGNED NULL,
  height_px INT UNSIGNED NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY bnr_order_files_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bnr_admins (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(60) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL,
  last_login_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY bnr_admins_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bnr_login_attempts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  ip_address VARCHAR(45) NOT NULL,
  attempted_at DATETIME NOT NULL,
  PRIMARY KEY (id),
  KEY bnr_login_attempts_ip (ip_address, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
