-- BaanPhak V.002 D1 Database Schema
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK(role IN ('customer', 'staff')),
  identifier TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS villas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  max_guests INTEGER NOT NULL,
  zone TEXT NOT NULL,
  amenities TEXT DEFAULT '[]',
  image_url TEXT NOT NULL,
  available INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  villa_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  phone TEXT NOT NULL,
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  guests INTEGER NOT NULL,
  total INTEGER NOT NULL,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending','confirmed','checked_in','checked_out','cancelled')),
  note TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  msg_type TEXT NOT NULL CHECK(msg_type IN ('text','image','call')),
  content TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO users (id, role, identifier, display_name, password_hash) VALUES
  ('cust-1', 'customer', 'ploy@example.com', 'คุณพลอย (ลูกค้า)', 'demo_hash_123456'),
  ('staff-1', 'staff', 'EMP-001', 'คุณต้น (ฝ่ายต้อนรับ)', 'demo_hash_123456'),
  ('staff-2', 'staff', 'EMP-002', 'คุณนัท (ผู้จัดการรีสอร์ต)', 'demo_hash_123456');
