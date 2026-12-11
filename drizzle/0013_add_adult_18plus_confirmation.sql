ALTER TABLE `users` ADD COLUMN `date_of_birth` text;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `adult_confirmed_at` integer;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `terms_accepted_at` integer;
--> statement-breakpoint
ALTER TABLE `users` ADD COLUMN `terms_version` text;
