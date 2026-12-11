CREATE TABLE call_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  caller_user_id INTEGER NOT NULL,
  caller_name TEXT NOT NULL,
  callee_user_id INTEGER NOT NULL,
  callee_name TEXT NOT NULL,
  contact_id INTEGER NOT NULL REFERENCES contacts(id),
  caller_contact_id INTEGER REFERENCES contacts(id),
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  offer_sdp TEXT NOT NULL,
  answer_sdp TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE call_signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES call_sessions(id),
  sender_user_id INTEGER NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
