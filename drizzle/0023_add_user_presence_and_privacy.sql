ALTER TABLE `users` ADD COLUMN `last_seen_at` integer;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `is_private` integer DEFAULT 0 NOT NULL;
