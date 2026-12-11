CREATE TABLE "bank_details" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"holder_name" text NOT NULL,
	"iban" text NOT NULL,
	"bank_name" text,
	"updated_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blocks" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"contact_id" integer NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_group_signals" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"from_user_id" integer NOT NULL,
	"to_user_id" integer NOT NULL,
	"kind" text NOT NULL,
	"payload" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_invites" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"inviter_user_id" integer NOT NULL,
	"inviter_name" text NOT NULL,
	"invitee_user_id" integer NOT NULL,
	"invitee_name" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp (3) NOT NULL,
	"responded_at" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "call_participants" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"user_name" text NOT NULL,
	"joined_at" timestamp (3) NOT NULL,
	"last_seen_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"caller_user_id" integer NOT NULL,
	"caller_name" text NOT NULL,
	"callee_user_id" integer NOT NULL,
	"callee_name" text NOT NULL,
	"contact_id" integer NOT NULL,
	"caller_contact_id" integer,
	"type" text NOT NULL,
	"status" text NOT NULL,
	"offer_sdp" text NOT NULL,
	"answer_sdp" text,
	"created_at" timestamp (3) NOT NULL,
	"updated_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_signals" (
	"id" serial PRIMARY KEY NOT NULL,
	"session_id" integer NOT NULL,
	"sender_user_id" integer NOT NULL,
	"payload" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calls" (
	"id" serial PRIMARY KEY NOT NULL,
	"contact_id" integer NOT NULL,
	"user_id" integer,
	"type" text NOT NULL,
	"direction" text NOT NULL,
	"duration_sec" integer NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "commissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"gift_id" text NOT NULL,
	"gift_name" text NOT NULL,
	"buyer_user_id" integer,
	"buyer_name" text NOT NULL,
	"contact_id" integer,
	"contact_name" text NOT NULL,
	"buyer_fee_eur_cents" integer NOT NULL,
	"recipient_fee_eur_cents" integer NOT NULL,
	"total_eur_cents" integer NOT NULL,
	"coins_charged" integer NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "friend_requests" (
	"id" serial PRIMARY KEY NOT NULL,
	"requester_user_id" integer NOT NULL,
	"requester_name" text NOT NULL,
	"addressee_user_id" integer NOT NULL,
	"addressee_name" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp (3) NOT NULL,
	"responded_at" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "hotel_call_participants" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_number" integer NOT NULL,
	"user_id" integer NOT NULL,
	"user_name" text NOT NULL,
	"joined_at" timestamp (3) NOT NULL,
	"last_seen_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hotel_call_signals" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_number" integer NOT NULL,
	"from_user_id" integer NOT NULL,
	"to_user_id" integer NOT NULL,
	"kind" text NOT NULL,
	"payload" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hotel_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_number" integer NOT NULL,
	"sender_user_id" integer,
	"sender_name" text,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"gift_id" text,
	"gift_name" text,
	"gift_icon" text,
	"gift_coins" integer,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hotel_rentals" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_number" integer NOT NULL,
	"tenant_user_id" integer NOT NULL,
	"tenant_name" text NOT NULL,
	"code" text,
	"guests_json" text NOT NULL,
	"closed" boolean NOT NULL,
	"started_at" timestamp (3) NOT NULL,
	"expires_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "login_attempts" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"user_id" integer,
	"success" boolean NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "media_gift_purchases" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"media_type" text NOT NULL,
	"media_blob_key" text NOT NULL,
	"media_mime" text NOT NULL,
	"coins_paid" integer NOT NULL,
	"status" text NOT NULL,
	"sent_contact_id" integer,
	"created_at" timestamp (3) NOT NULL,
	"sent_at" timestamp (3)
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"contact_id" integer NOT NULL,
	"sender" text NOT NULL,
	"sender_user_id" integer,
	"sender_name" text,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"gift_id" text,
	"gift_name" text,
	"gift_icon" text,
	"gift_coins" integer,
	"media_blob_key" text,
	"media_type" text,
	"media_mime" text,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"coins_amount" integer NOT NULL,
	"eur_cents" integer NOT NULL,
	"iban_last4" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" serial PRIMARY KEY NOT NULL,
	"reporter_user_id" integer NOT NULL,
	"reporter_name" text NOT NULL,
	"contact_id" integer NOT NULL,
	"contact_name" text NOT NULL,
	"reason" text NOT NULL,
	"details" text,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_call_participants" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"user_name" text NOT NULL,
	"joined_at" timestamp (3) NOT NULL,
	"last_seen_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_call_signals" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_id" integer NOT NULL,
	"from_user_id" integer NOT NULL,
	"to_user_id" integer NOT NULL,
	"kind" text NOT NULL,
	"payload" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_follows" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"user_name" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"user_name" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "room_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"room_id" integer NOT NULL,
	"sender_user_id" integer,
	"sender_name" text,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"gift_id" text,
	"gift_name" text,
	"gift_icon" text,
	"gift_coins" integer,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"visibility" text NOT NULL,
	"owner_user_id" integer NOT NULL,
	"owner_name" text NOT NULL,
	"invite_code" text,
	"color" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "security_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"user_name" text NOT NULL,
	"kind" text NOT NULL,
	"detail" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"created_at" timestamp (3) NOT NULL,
	"expires_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_balances" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"currency" text NOT NULL,
	"amount_minor" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"product_id" integer NOT NULL,
	"partner_id" integer NOT NULL,
	"product_name" text NOT NULL,
	"partner_name" text NOT NULL,
	"price_eur_cents" integer NOT NULL,
	"currency" text NOT NULL,
	"amount_minor" integer NOT NULL,
	"commission_eur_cents" integer NOT NULL,
	"partner_eur_cents" integer NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_partners" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country" text NOT NULL,
	"commission_percent" integer NOT NULL,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_products" (
	"id" serial PRIMARY KEY NOT NULL,
	"partner_id" integer NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category" text NOT NULL,
	"price_eur_cents" integer NOT NULL,
	"image_blob_key" text,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"coins_delta" integer NOT NULL,
	"eur_cents" integer,
	"created_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"password_salt" text NOT NULL,
	"color" text NOT NULL,
	"photo_blob_key" text,
	"date_of_birth" text,
	"adult_confirmed_at" timestamp (3),
	"terms_accepted_at" timestamp (3),
	"terms_version" text,
	"created_at" timestamp (3) NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "wallet" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"balance_coins" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_group_signals" ADD CONSTRAINT "call_group_signals_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_invites" ADD CONSTRAINT "call_invites_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_participants" ADD CONSTRAINT "call_participants_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_sessions" ADD CONSTRAINT "call_sessions_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_sessions" ADD CONSTRAINT "call_sessions_caller_contact_id_contacts_id_fk" FOREIGN KEY ("caller_contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_signals" ADD CONSTRAINT "call_signals_session_id_call_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."call_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calls" ADD CONSTRAINT "calls_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_call_participants" ADD CONSTRAINT "room_call_participants_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_call_signals" ADD CONSTRAINT "room_call_signals_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_follows" ADD CONSTRAINT "room_follows_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_messages" ADD CONSTRAINT "room_messages_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_products" ADD CONSTRAINT "shop_products_partner_id_shop_partners_id_fk" FOREIGN KEY ("partner_id") REFERENCES "public"."shop_partners"("id") ON DELETE no action ON UPDATE no action;