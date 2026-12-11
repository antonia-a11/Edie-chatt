CREATE TABLE message_trash (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  scope TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  contact_name TEXT,
  sender_name TEXT,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  gift_name TEXT,
  media_blob_key TEXT,
  media_type TEXT,
  deleted_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX message_trash_user_expires ON message_trash (user_id, expires_at);
