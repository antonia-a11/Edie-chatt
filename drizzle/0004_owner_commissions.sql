CREATE TABLE commissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gift_id TEXT NOT NULL,
  gift_name TEXT NOT NULL,
  buyer_user_id INTEGER,
  buyer_name TEXT NOT NULL,
  contact_id INTEGER,
  contact_name TEXT NOT NULL,
  buyer_fee_eur_cents INTEGER NOT NULL,
  recipient_fee_eur_cents INTEGER NOT NULL,
  total_eur_cents INTEGER NOT NULL,
  coins_charged INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
