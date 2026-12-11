CREATE TABLE atm_consents (
  user_id INTEGER PRIMARY KEY,
  terms_version TEXT NOT NULL,
  consented_at INTEGER NOT NULL
);
