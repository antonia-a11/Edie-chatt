CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  color TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN sender_user_id INTEGER;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN sender_name TEXT;
--> statement-breakpoint
ALTER TABLE transactions ADD COLUMN user_id INTEGER;
--> statement-breakpoint
ALTER TABLE calls ADD COLUMN user_id INTEGER;
--> statement-breakpoint
DROP TABLE wallet;
--> statement-breakpoint
CREATE TABLE wallet (
  user_id INTEGER PRIMARY KEY,
  balance_coins INTEGER NOT NULL
);
