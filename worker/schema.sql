PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  login_id TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS member_addresses (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT '기본 배송지',
  recipient_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  postal_code TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL,
  address_detail TEXT NOT NULL DEFAULT '',
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS member_addresses_user_id ON member_addresses(user_id);

CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('wedding', 'birthday', 'gathering')),
  published_at TEXT NOT NULL,
  theme_id INTEGER NOT NULL,
  names TEXT NOT NULL,
  title TEXT NOT NULL,
  event_date TEXT NOT NULL,
  venue TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS invitations_public_path ON invitations(category, published_at);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  product TEXT NOT NULL,
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PAYMENT_PENDING',
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  carrier TEXT NOT NULL DEFAULT '',
  tracking_number TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS themes (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('invitation', 'postcard')),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Keep catalog IDs stable for saved invitations and payment records.
INSERT OR IGNORE INTO themes (id,kind,name,category,price) VALUES
('0','invitation','그리너리 레터','wedding',29000),
('1','invitation','에버 애프터','wedding',29000),
('2','invitation','디어 모먼트','baby',24000),
('3','invitation','미드나잇 가든','party',24000),
('4','postcard','라인 아트','line',29000),
('5','postcard','캘리그라피','calligraphy',29000),
('6','postcard','갤러리','gallery',29000);

CREATE TABLE IF NOT EXISTS signup_codes (
  email TEXT PRIMARY KEY, challenge TEXT NOT NULL UNIQUE, code_hash TEXT NOT NULL,
  sent INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, proof TEXT
);
CREATE TABLE IF NOT EXISTS member_emails (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, email TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS theme_designs (
  theme_id TEXT PRIMARY KEY REFERENCES themes(id),
  background TEXT NOT NULL DEFAULT '',
  ink TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS theme_discounts (theme_id TEXT PRIMARY KEY REFERENCES themes(id), sale_price INTEGER NOT NULL CHECK (sale_price >= 0));

CREATE TABLE IF NOT EXISTS postcard_illustration_quotas (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  used_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX IF NOT EXISTS member_emails_email ON member_emails(email);

CREATE TABLE IF NOT EXISTS member_phones (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS phone_verification_codes (
  phone TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1,
  window_start INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  proof TEXT,
  verified_at INTEGER
);

CREATE TABLE IF NOT EXISTS referral_codes (
  code TEXT PRIMARY KEY,
  expires_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS member_referrals (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  referral_code TEXT NOT NULL REFERENCES referral_codes(code),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO referral_codes (code, expires_at, active) VALUES
('ONLETTER2026', '2099-12-31T23:59:59Z', 1),
('WELCOME10', '2099-12-31T23:59:59Z', 1),
('EXPIRED2025', '2025-12-31T23:59:59Z', 1);
