CREATE TABLE friend_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_user_id INTEGER NOT NULL,
  requester_name TEXT NOT NULL,
  addressee_user_id INTEGER NOT NULL,
  addressee_name TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  responded_at INTEGER
);
