CREATE TABLE atm_receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  coins_delta INTEGER NOT NULL,
  eur_cents INTEGER,
  fee_coins INTEGER NOT NULL,
  fee_eur_cents INTEGER NOT NULL,
  balance_after_coins INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX atm_receipts_user_id_idx ON atm_receipts (user_id, id);
