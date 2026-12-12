-- Sync 2026-12-12: one friends room profile fields + live broadcasts,
-- viewers, signals, comments, gifts, duels, proposals.
-- Idempotent: safe on the existing Render database.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "marital_status" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "education" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "has_children" integer;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "age" integer;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "profile_completed_at" timestamp(3);
CREATE TABLE IF NOT EXISTS "live_broadcasts" (
  "id" serial PRIMARY KEY,
  "session_id" integer NOT NULL REFERENCES "call_sessions"("id"),
  "host_user_id" integer NOT NULL,
  "partner_user_id" integer NOT NULL,
  "status" text NOT NULL,
  "started_at" timestamp(3) NOT NULL,
  "ended_at" timestamp(3),
  "last_seen_at" timestamp(3) NOT NULL
);
CREATE TABLE IF NOT EXISTS "live_viewers" (
  "id" serial PRIMARY KEY,
  "live_id" integer NOT NULL REFERENCES "live_broadcasts"("id"),
  "user_id" integer NOT NULL,
  "role" text NOT NULL DEFAULT 'viewer',
  "joined_at" timestamp(3) NOT NULL,
  "last_seen_at" timestamp(3) NOT NULL
);
CREATE TABLE IF NOT EXISTS "live_signals" (
  "id" serial PRIMARY KEY,
  "live_id" integer NOT NULL REFERENCES "live_broadcasts"("id"),
  "from_user_id" integer NOT NULL,
  "to_user_id" integer NOT NULL,
  "kind" text NOT NULL,
  "payload" text NOT NULL,
  "created_at" timestamp(3) NOT NULL
);
CREATE TABLE IF NOT EXISTS "live_comments" (
  "id" serial PRIMARY KEY,
  "live_id" integer NOT NULL REFERENCES "live_broadcasts"("id"),
  "user_id" integer NOT NULL,
  "user_name" text NOT NULL,
  "body" text NOT NULL,
  "created_at" timestamp(3) NOT NULL
);
CREATE TABLE IF NOT EXISTS "live_gifts" (
  "id" serial PRIMARY KEY,
  "live_id" integer NOT NULL REFERENCES "live_broadcasts"("id"),
  "sender_user_id" integer NOT NULL,
  "sender_name" text NOT NULL,
  "recipient_user_id" integer NOT NULL,
  "recipient_name" text NOT NULL,
  "gift_id" text NOT NULL,
  "gift_name" text NOT NULL,
  "coins" integer NOT NULL,
  "created_at" timestamp(3) NOT NULL
);
CREATE TABLE IF NOT EXISTS "live_duels" (
  "id" serial PRIMARY KEY,
  "live_id" integer NOT NULL REFERENCES "live_broadcasts"("id"),
  "challenger_user_id" integer NOT NULL,
  "opponent_user_id" integer NOT NULL,
  "duration_minutes" integer NOT NULL,
  "status" text NOT NULL,
  "winner_user_id" integer,
  "proposed_at" timestamp(3) NOT NULL,
  "started_at" timestamp(3),
  "ends_at" timestamp(3),
  "finished_at" timestamp(3)
);
CREATE TABLE IF NOT EXISTS "live_proposals" (
  "id" serial PRIMARY KEY,
  "session_id" integer NOT NULL REFERENCES "call_sessions"("id"),
  "proposer_user_id" integer NOT NULL,
  "partner_user_id" integer NOT NULL,
  "status" text NOT NULL,
  "live_id" integer REFERENCES "live_broadcasts"("id"),
  "proposed_at" timestamp(3) NOT NULL,
  "responded_at" timestamp(3)
);
