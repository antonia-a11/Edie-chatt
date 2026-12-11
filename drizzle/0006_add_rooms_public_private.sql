CREATE TABLE rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT,
  visibility TEXT NOT NULL,
  owner_user_id INTEGER NOT NULL,
  owner_name TEXT NOT NULL,
  invite_code TEXT,
  color TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE room_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  user_id INTEGER NOT NULL,
  user_name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE room_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id),
  sender_user_id INTEGER,
  sender_name TEXT,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  gift_id TEXT,
  gift_name TEXT,
  gift_icon TEXT,
  gift_coins INTEGER,
  created_at INTEGER NOT NULL
);
