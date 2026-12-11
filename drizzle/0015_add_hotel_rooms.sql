CREATE TABLE `hotel_rentals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room_number` integer NOT NULL,
	`tenant_user_id` integer NOT NULL,
	`tenant_name` text NOT NULL,
	`guests_json` text NOT NULL,
	`closed` integer NOT NULL,
	`started_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `hotel_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room_number` integer NOT NULL,
	`sender_user_id` integer,
	`sender_name` text,
	`kind` text NOT NULL,
	`body` text NOT NULL,
	`gift_id` text,
	`gift_name` text,
	`gift_icon` text,
	`gift_coins` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `hotel_call_participants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room_number` integer NOT NULL,
	`user_id` integer NOT NULL,
	`user_name` text NOT NULL,
	`joined_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `hotel_call_signals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room_number` integer NOT NULL,
	`from_user_id` integer NOT NULL,
	`to_user_id` integer NOT NULL,
	`kind` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` integer NOT NULL
);
