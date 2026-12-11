CREATE TABLE profile_moderation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  target_user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX profile_moderation_user_target ON profile_moderation (user_id, target_user_id, kind);
--> statement-breakpoint
CREATE TABLE user_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_user_id INTEGER NOT NULL,
  reporter_name TEXT NOT NULL,
  target_user_id INTEGER NOT NULL,
  target_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  created_at INTEGER NOT NULL
);
