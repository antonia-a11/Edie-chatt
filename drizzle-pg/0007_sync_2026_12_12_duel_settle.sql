ALTER TABLE live_gifts ADD COLUMN IF NOT EXISTS duel_id integer;
ALTER TABLE live_gifts ADD COLUMN IF NOT EXISTS credit_coins integer;
ALTER TABLE live_gifts ADD COLUMN IF NOT EXISTS credited_at timestamp(3);
CREATE INDEX IF NOT EXISTS live_gifts_duel_id_idx ON live_gifts (duel_id);
ALTER TABLE live_duels ADD COLUMN IF NOT EXISTS challenger_credited_coins integer NOT NULL DEFAULT 0;
ALTER TABLE live_duels ADD COLUMN IF NOT EXISTS opponent_credited_coins integer NOT NULL DEFAULT 0;
ALTER TABLE live_duels ADD COLUMN IF NOT EXISTS settled_at timestamp(3);
