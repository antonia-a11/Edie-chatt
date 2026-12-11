-- Sync 11 Dec 2026: hotel entry requests, presence/privacy, virtual
-- Bankomat (ATM), message hide/trash, friend-request intro messages,
-- profile moderation/reports. Idempotent so it is safe on the existing
-- Render database and on a fresh one.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_seen_at" timestamp(3);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_private" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "hotel_entry_requests" (
  "id" serial PRIMARY KEY NOT NULL,
  "room_number" integer NOT NULL,
  "rental_id" integer NOT NULL,
  "requester_user_id" integer NOT NULL,
  "requester_name" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "created_at" timestamp(3) NOT NULL,
  "decided_at" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "atm_accounts" (
  "user_id" integer PRIMARY KEY NOT NULL,
  "pin_hash" text NOT NULL,
  "pin_salt" text NOT NULL,
  "failed_attempts" integer DEFAULT 0 NOT NULL,
  "locked_until" timestamp(3),
  "card_blocked" integer DEFAULT 0 NOT NULL,
  "unblock_failed_attempts" integer DEFAULT 0 NOT NULL,
  "unblock_locked_until" timestamp(3),
  "created_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "atm_consents" (
  "user_id" integer PRIMARY KEY NOT NULL,
  "terms_version" text NOT NULL,
  "consented_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "atm_receipts" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL,
  "kind" text NOT NULL,
  "title" text NOT NULL,
  "detail" text NOT NULL,
  "coins_delta" integer NOT NULL,
  "eur_cents" integer,
  "fee_coins" integer NOT NULL,
  "fee_eur_cents" integer NOT NULL,
  "balance_after_coins" integer NOT NULL,
  "created_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "atm_receipts_user_id_idx" ON "atm_receipts" ("user_id", "id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "message_hidden" (
  "id" serial PRIMARY KEY NOT NULL,
  "scope" text NOT NULL,
  "message_id" integer NOT NULL,
  "user_id" integer NOT NULL,
  "created_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "message_hidden_unique" ON "message_hidden" ("scope", "message_id", "user_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "message_trash" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL,
  "scope" text NOT NULL,
  "message_id" integer NOT NULL,
  "contact_name" text,
  "sender_name" text,
  "kind" text NOT NULL,
  "body" text NOT NULL,
  "gift_name" text,
  "media_blob_key" text,
  "media_type" text,
  "deleted_at" timestamp(3) NOT NULL,
  "expires_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "message_trash_user_expires" ON "message_trash" ("user_id", "expires_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "friend_request_messages" (
  "id" serial PRIMARY KEY NOT NULL,
  "request_id" integer NOT NULL,
  "sender_user_id" integer NOT NULL,
  "body" text NOT NULL,
  "created_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "friend_request_messages_request" ON "friend_request_messages" ("request_id", "id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "profile_moderation" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL,
  "target_user_id" integer NOT NULL,
  "kind" text NOT NULL,
  "created_at" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "profile_moderation_user_target" ON "profile_moderation" ("user_id", "target_user_id", "kind");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_reports" (
  "id" serial PRIMARY KEY NOT NULL,
  "reporter_user_id" integer NOT NULL,
  "reporter_name" text NOT NULL,
  "target_user_id" integer NOT NULL,
  "target_name" text NOT NULL,
  "reason" text NOT NULL,
  "details" text,
  "created_at" timestamp(3) NOT NULL
);
