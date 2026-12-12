-- Sync 2026-12-12: Web Push (push_subscriptions + app_settings for
-- VAPID keys). Idempotent: safe on the existing Render database.
CREATE TABLE IF NOT EXISTS "push_subscriptions" (
  "id" serial PRIMARY KEY,
  "user_id" integer NOT NULL,
  "endpoint" text NOT NULL UNIQUE,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "created_at" timestamp(3) NOT NULL,
  "updated_at" timestamp(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "push_subscriptions_user" ON "push_subscriptions" ("user_id");
CREATE TABLE IF NOT EXISTS "app_settings" (
  "key" text PRIMARY KEY,
  "value" text NOT NULL,
  "updated_at" timestamp(3) NOT NULL
);
