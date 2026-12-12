CREATE TABLE live_duels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  live_id INTEGER NOT NULL REFERENCES live_broadcasts(id),
  challenger_user_id INTEGER NOT NULL,
  opponent_user_id INTEGER NOT NULL,
  duration_minutes INTEGER NOT NULL,
  status TEXT NOT NULL,
  winner_user_id INTEGER,
  proposed_at INTEGER NOT NULL,
  started_at INTEGER,
  ends_at INTEGER,
  finished_at INTEGER
);
