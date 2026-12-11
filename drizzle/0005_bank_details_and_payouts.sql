CREATE TABLE bank_details (
  user_id INTEGER PRIMARY KEY,
  holder_name TEXT NOT NULL,
  iban TEXT NOT NULL,
  bank_name TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE payouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  coins_amount INTEGER NOT NULL,
  eur_cents INTEGER NOT NULL,
  iban_last4 TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
