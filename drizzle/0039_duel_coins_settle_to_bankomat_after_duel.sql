ALTER TABLE live_gifts ADD COLUMN duel_id integer;
--> statement-breakpoint
ALTER TABLE live_gifts ADD COLUMN credit_coins integer;
--> statement-breakpoint
ALTER TABLE live_gifts ADD COLUMN credited_at integer;
--> statement-breakpoint
CREATE INDEX live_gifts_duel_id_idx ON live_gifts (duel_id);
--> statement-breakpoint
ALTER TABLE live_duels ADD COLUMN challenger_credited_coins integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE live_duels ADD COLUMN opponent_credited_coins integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE live_duels ADD COLUMN settled_at integer;
