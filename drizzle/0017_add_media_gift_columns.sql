ALTER TABLE `messages` ADD COLUMN `media_blob_key` text;
--> statement-breakpoint
ALTER TABLE `messages` ADD COLUMN `media_type` text;
--> statement-breakpoint
ALTER TABLE `messages` ADD COLUMN `media_mime` text;
--> statement-breakpoint
CREATE TABLE `media_gift_purchases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`media_type` text NOT NULL,
	`media_blob_key` text NOT NULL,
	`media_mime` text NOT NULL,
	`coins_paid` integer NOT NULL,
	`status` text NOT NULL,
	`sent_contact_id` integer,
	`created_at` integer NOT NULL,
	`sent_at` integer
);
