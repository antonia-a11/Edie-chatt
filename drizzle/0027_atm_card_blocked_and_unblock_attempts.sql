ALTER TABLE atm_accounts ADD COLUMN card_blocked INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE atm_accounts ADD COLUMN unblock_failed_attempts INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE atm_accounts ADD COLUMN unblock_locked_until INTEGER;
--> statement-breakpoint
UPDATE atm_accounts SET card_blocked = 1 WHERE locked_until IS NOT NULL AND locked_until > CAST(strftime('%s', 'now') AS INTEGER) * 1000;
