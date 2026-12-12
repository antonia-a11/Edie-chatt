-- Sync 2026-12-12: one-time 24-hour-deletion notice confirmation.
-- Idempotent: safe on the existing Render database.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "delete_notice_confirmed_at" timestamp(3);
