ALTER TABLE live_broadcasts ADD COLUMN IF NOT EXISTS like_count integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS live_likes (
  id serial PRIMARY KEY NOT NULL,
  live_id integer NOT NULL REFERENCES live_broadcasts(id),
  user_id integer NOT NULL,
  user_name text NOT NULL,
  amount integer DEFAULT 1 NOT NULL,
  created_at timestamp(3) NOT NULL
);
