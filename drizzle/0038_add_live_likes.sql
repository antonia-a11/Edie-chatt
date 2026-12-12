ALTER TABLE live_broadcasts ADD COLUMN like_count integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE live_likes (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  live_id integer NOT NULL REFERENCES live_broadcasts(id),
  user_id integer NOT NULL,
  user_name text NOT NULL,
  amount integer DEFAULT 1 NOT NULL,
  created_at integer NOT NULL
);
