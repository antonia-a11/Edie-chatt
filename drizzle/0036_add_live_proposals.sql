CREATE TABLE live_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES call_sessions(id),
  proposer_user_id INTEGER NOT NULL,
  partner_user_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  live_id INTEGER REFERENCES live_broadcasts(id),
  proposed_at INTEGER NOT NULL,
  responded_at INTEGER
);
