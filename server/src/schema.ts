// Drizzle schema for the Messenger aplikácia space — PostgreSQL
// (Step 2 of the Render migration: rewritten from drizzle-orm/sqlite-core
// to drizzle-orm/pg-core. Same tables, fields, prices and rules — only
// the dialect changed. The SQLite schema is kept in /tmp only;
// drizzle/*.sql (SQLite) is NOT used by the standalone server any more.)
//
// Accounts: users register with name, e-mail and password; sessions are
// opaque tokens stored server-side. Conversations and the contact list
// are shared by everyone signed in; each message records which user
// sent it. The coin wallet, transactions and call history belong to
// each user. The SQL files under drizzle-pg/ create this shape in Postgres.

import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  // Social sign-in providers this account was created through, as a
  // JSON array of "google" / "facebook" (e.g. '["google"]'). Null for
  // accounts registered with e-mail and password. Accounts created
  // through Google/Facebook get a random, unknown password hash, so
  // they can only sign in through their provider. A social sign-in
  // never takes over an existing password account by e-mail alone —
  // such an account keeps signing in with its password.
  socialProviders: text("social_providers"),
  // Gradient key (e.g. "blue", "pink") used for the initial avatar.
  color: text("color").notNull(),
  // Blob key of the user's profile photo (ctx.blobs), or null when the
  // user has not added one — then the initial avatar is shown instead.
  photoBlobKey: text("photo_blob_key"),
  // 18+ age verification (the whole app is adults-only): the date of
  // birth the user gave at registration / at the global age gate, as
  // "YYYY-MM-DD". Null for accounts created before the 18+ terms
  // existed — those users must confirm through the age gate first.
  dateOfBirth: text("date_of_birth"),
  // When the user confirmed they are 18 or older, and when they
  // accepted the terms of use; termsVersion is the version of the
  // terms they accepted (see TERMS_VERSION in actions.ts).
  adultConfirmedAt: timestamp("adult_confirmed_at", { mode: "date", precision: 3 }),
  termsAcceptedAt: timestamp("terms_accepted_at", { mode: "date", precision: 3 }),
  termsVersion: text("terms_version"),
  // Presence (Online/Offline) + account privacy (0 public, 1 private),
  // synced 11 Dec 2026 from the live app.
  lastSeenAt: timestamp("last_seen_at", { mode: "date", precision: 3 }),
  isPrivate: integer("is_private").notNull().default(0),
  // Personal profile filled in right after registering, before entering
  // the friends room (synced 12 Dec 2026): marital status, education,
  // children, age, country. All null until saved; profileCompletedAt
  // is set the first time the whole profile is saved.
  maritalStatus: text("marital_status", {
    enum: ["single", "married", "widowed", "divorced", "partner"],
  }),
  education: text("education", {
    enum: ["basic", "secondary", "vocational", "university", "other"],
  }),
  hasChildren: integer("has_children"),
  age: integer("age"),
  country: text("country"),
  profileCompletedAt: timestamp("profile_completed_at", {
    mode: "date",
    precision: 3,
  }),
  // One-time 24-hour-deletion notice read-confirmation (synced
  // 12 Dec 2026): null = not confirmed yet, show the notice once.
  deleteNoticeConfirmedAt: timestamp("delete_notice_confirmed_at", {
    mode: "date",
    precision: 3,
  }),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Own-media gift purchases (the gift gallery's empty slots): paying
// comes FIRST. The sender pays for their photo/video gift (coins are
// deducted, the media stored) and only then may they send it — one
// payment buys exactly one send. status: "paid" (paid, not yet sent)
// -> "sent" (delivered into a conversation as a gift message).
export const mediaGiftPurchases = pgTable("media_gift_purchases", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  mediaType: text("media_type", { enum: ["photo", "video"] }).notNull(),
  mediaBlobKey: text("media_blob_key").notNull(),
  mediaMime: text("media_mime").notNull(),
  coinsPaid: integer("coins_paid").notNull(),
  status: text("status", { enum: ["paid", "sent"] }).notNull(),
  sentContactId: integer("sent_contact_id"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  sentAt: timestamp("sent_at", { mode: "date", precision: 3 }),
});

export const sessions = pgTable("sessions", {
  token: text("token").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  expiresAt: timestamp("expires_at", { mode: "date", precision: 3 }).notNull(),
});

// ---------------------------------------------------------------------------
// Ochrana proti podvodom a bezpečnosť (fraud protection & security)
// ---------------------------------------------------------------------------
//
// Every sign-in attempt is recorded here (per e-mail address, success
// or failure). After too many failed attempts in a short window the
// server locks sign-in for that account for a while, so a password
// cannot be guessed by trying — the lock is computed from these rows,
// and a successful sign-in clears the failures again.
export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(),
  // The e-mail address the attempt was made with (lowercased).
  email: text("email").notNull(),
  // The account the e-mail belongs to, when it exists.
  userId: integer("user_id"),
  success: boolean("success").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// The per-account security log: sign-ins, bank-account changes,
// payouts, operations the server stopped at a daily anti-fraud limit,
// "sign out everywhere" and contacts flagged for the owner after
// repeated reports. Each user sees their own events in the Security
// section; the founder sees the flagged contacts and the recent
// events across the app there too.
export const securityEvents = pgTable("security_events", {
  id: serial("id").primaryKey(),
  // The account the event belongs to; null for events about a contact
  // (a contact flagged after repeated reports).
  userId: integer("user_id"),
  // Display name of the user (or of the flagged contact).
  userName: text("user_name").notNull(),
  kind: text("kind", {
    enum: [
      "login_success",
      "login_failed",
      "login_locked",
      "bank_details_changed",
      "payout_requested",
      "limit_blocked",
      "sessions_closed",
      "contact_flagged",
    ],
  }).notNull(),
  // Short Slovak explanation shown in the Security section.
  detail: text("detail").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const contacts = pgTable("contacts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  // Gradient key (e.g. "blue", "pink") used for the initial avatar.
  color: text("color").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id")
    .notNull()
    .references(() => contacts.id),
  // Who wrote it relative to the conversation: "me" or "contact".
  sender: text("sender", { enum: ["me", "contact"] }).notNull(),
  // The signed-in user who sent it (null for pre-account rows).
  senderUserId: integer("sender_user_id"),
  senderName: text("sender_name"),
  // "text" for a normal bubble, "gift" for a gift card in the chat.
  kind: text("kind", { enum: ["text", "gift", "media"] }).notNull(),
  body: text("body").notNull(),
  giftId: text("gift_id"),
  giftName: text("gift_name"),
  giftIcon: text("gift_icon"),
  giftCoins: integer("gift_coins"),
  // Own-media gift (a photo or video the sender picked from their own
  // gallery in the gift gallery's empty slots): the media bytes live
  // in blob storage under this key; mediaType is "photo" or "video"
  // and mediaMime its MIME type. All three are null for normal
  // messages and catalog gifts.
  mediaBlobKey: text("media_blob_key"),
  mediaType: text("media_type", { enum: ["photo", "video"] }),
  mediaMime: text("media_mime"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Real 1:1 call signaling. A call session is one call between two
// registered users: the caller stores their WebRTC offer SDP, the
// callee answers with their answer SDP, and both sides exchange ICE
// candidates through call_signals while the session is polled. Status
// flow: ringing -> active -> ended; ringing can also end as declined
// (callee rejected), missed (nobody answered within the ring timeout)
// or cancelled (caller hung up while it was still ringing).
export const callSessions = pgTable("call_sessions", {
  id: serial("id").primaryKey(),
  callerUserId: integer("caller_user_id").notNull(),
  callerName: text("caller_name").notNull(),
  calleeUserId: integer("callee_user_id").notNull(),
  calleeName: text("callee_name").notNull(),
  // The contact the caller dialed (represents the callee).
  contactId: integer("contact_id")
    .notNull()
    .references(() => contacts.id),
  // The contact representing the caller, for the callee's side of the
  // call (gift sending and call logging). Null when no contact with the
  // caller's name existed and none could be created.
  callerContactId: integer("caller_contact_id").references(
    () => contacts.id,
  ),
  type: text("type", { enum: ["video", "voice"] }).notNull(),
  status: text("status", {
    enum: ["ringing", "active", "ended", "declined", "missed", "cancelled"],
  }).notNull(),
  offerSdp: text("offer_sdp").notNull(),
  answerSdp: text("answer_sdp"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: timestamp("updated_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ICE candidates exchanged between the two parties of a call session,
// stored as JSON payloads and delivered to the other side by polling.
export const callSignals = pgTable("call_signals", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => callSessions.id),
  senderUserId: integer("sender_user_id").notNull(),
  payload: text("payload").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Pridávanie ľudí do bežiaceho hovoru (Messenger-style add-people)
// ---------------------------------------------------------------------------
//
// During a live 1:1 call either participant can invite another
// registered user to join. The invited person NEVER joins directly:
// an invite row is created in "pending" and the person joins only
// after they explicitly accept it (respondCallInvite). Declined,
// expired (60 s) and cancelled invites never join. Accepted invitees
// become extra participants of the same call session: their presence
// lives in call_participants and their WebRTC mesh signaling (one
// connection per pair, like the room group call) in
// call_group_signals. The original caller↔callee pair keeps using
// call_sessions / call_signals above — the group tables only carry
// the pairs that involve an added participant.
export const callInvites = pgTable("call_invites", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => callSessions.id),
  inviterUserId: integer("inviter_user_id").notNull(),
  inviterName: text("inviter_name").notNull(),
  inviteeUserId: integer("invitee_user_id").notNull(),
  inviteeName: text("invitee_name").notNull(),
  status: text("status", {
    enum: ["pending", "accepted", "declined", "expired", "cancelled"],
  }).notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  respondedAt: timestamp("responded_at", { mode: "date", precision: 3 }),
});

// Presence of the ADDED participants of a call session (the original
// caller and callee are always participants via the session itself
// and do not need a row here). Rows not seen for a while are treated
// as left and cleaned up lazily on read, exactly like room calls.
export const callParticipants = pgTable("call_participants", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => callSessions.id),
  userId: integer("user_id").notNull(),
  userName: text("user_name").notNull(),
  joinedAt: timestamp("joined_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSeenAt: timestamp("last_seen_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// WebRTC mesh signaling for the added participants of a call: an
// offer SDP, an answer SDP or an ICE candidate addressed from one
// participant to one other participant, delivered by polling.
export const callGroupSignals = pgTable("call_group_signals", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => callSessions.id),
  fromUserId: integer("from_user_id").notNull(),
  toUserId: integer("to_user_id").notNull(),
  kind: text("kind", { enum: ["offer", "answer", "ice"] }).notNull(),
  payload: text("payload").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const calls = pgTable("calls", {
  id: serial("id").primaryKey(),
  contactId: integer("contact_id")
    .notNull()
    .references(() => contacts.id),
  // The signed-in user whose call history this belongs to.
  userId: integer("user_id"),
  type: text("type", { enum: ["video", "voice"] }).notNull(),
  direction: text("direction", {
    enum: ["outgoing", "incoming", "missed"],
  }).notNull(),
  durationSec: integer("duration_sec").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const wallet = pgTable("wallet", {
  userId: integer("user_id").primaryKey(),
  balanceCoins: integer("balance_coins").notNull(),
});

export const transactions = pgTable("transactions", {
  id: serial("id").primaryKey(),
  // The signed-in user the transaction belongs to.
  userId: integer("user_id"),
  kind: text("kind", {
    enum: ["topup", "gift", "gift_received", "payout", "hotel", "shop", "transfer", "transfer_received", "receipt_fee"],
  }).notNull(),
  label: text("label").notNull(),
  coinsDelta: integer("coins_delta").notNull(),
  eurCents: integer("eur_cents"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Owner revenue ledger: every purchased banknote gift records the
// founder's 3.50 EUR share here, and so does every partner-company sale
// in the Obchod section (the founder's agreed percentage) — amounts in
// euro cents, split into a buyer-side and a recipient-side fee.
export const commissions = pgTable("commissions", {
  id: serial("id").primaryKey(),
  giftId: text("gift_id").notNull(),
  giftName: text("gift_name").notNull(),
  buyerUserId: integer("buyer_user_id"),
  buyerName: text("buyer_name").notNull(),
  contactId: integer("contact_id"),
  contactName: text("contact_name").notNull(),
  buyerFeeEurCents: integer("buyer_fee_eur_cents").notNull(),
  recipientFeeEurCents: integer("recipient_fee_eur_cents").notNull(),
  totalEurCents: integer("total_eur_cents").notNull(),
  coinsCharged: integer("coins_charged").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Bank account a user cashes out to (gift-to-money conversion).
export const bankDetails = pgTable("bank_details", {
  userId: integer("user_id").primaryKey(),
  holderName: text("holder_name").notNull(),
  iban: text("iban").notNull(),
  bankName: text("bank_name"),
  updatedAt: timestamp("updated_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Cash-out requests: coins converted to EUR, paid by bank transfer.
// A payout counts as "processing" for its first 5 minutes, then "paid".
export const payouts = pgTable("payouts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  coinsAmount: integer("coins_amount").notNull(),
  eurCents: integer("eur_cents").notNull(),
  ibanLast4: text("iban_last4").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Chat rooms: group conversations. "public" rooms are visible to every
// signed-in user and anyone can join; "private" rooms are visible only
// to their members and are joined with an invite code.
export const rooms = pgTable("rooms", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  visibility: text("visibility", { enum: ["public", "private"] }).notNull(),
  ownerUserId: integer("owner_user_id").notNull(),
  ownerName: text("owner_name").notNull(),
  // Join code for private rooms (null for public rooms).
  inviteCode: text("invite_code"),
  // Gradient key (e.g. "blue", "pink") used for the room avatar.
  color: text("color").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const roomMembers = pgTable("room_members", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => rooms.id),
  userId: integer("user_id").notNull(),
  userName: text("user_name").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Following: a signed-in user follows a room (e.g. from its video call)
// to signal they watch it. One row per user + room; toggling deletes it.
export const roomFollows = pgTable("room_follows", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => rooms.id),
  userId: integer("user_id").notNull(),
  userName: text("user_name").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Connection requests between registered users: a person finds someone
// by name and sends them a request; only when the other side accepts
// does the shared contact for that person appear, and from then on the
// two can chat, call and send each other gifts. A declined request can
// be sent again later.
export const friendRequests = pgTable("friend_requests", {
  id: serial("id").primaryKey(),
  requesterUserId: integer("requester_user_id").notNull(),
  requesterName: text("requester_name").notNull(),
  addresseeUserId: integer("addressee_user_id").notNull(),
  addresseeName: text("addressee_name").notNull(),
  status: text("status", {
    enum: ["pending", "accepted", "declined"],
  }).notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  respondedAt: timestamp("responded_at", { mode: "date", precision: 3 }),
});

// Blocking: a signed-in user blocks a contact. While blocked, that user
// cannot send messages or gifts to the contact and the contact is marked
// as blocked in their chat list. Personal to the blocker — the shared
// conversation itself stays untouched for everyone else.
export const blocks = pgTable("blocks", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  contactId: integer("contact_id")
    .notNull()
    .references(() => contacts.id),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Reports: a signed-in user reports a contact for breaking the community
// rules. Reports are stored for the app owner to review.
export const reports = pgTable("reports", {
  id: serial("id").primaryKey(),
  reporterUserId: integer("reporter_user_id").notNull(),
  reporterName: text("reporter_name").notNull(),
  contactId: integer("contact_id")
    .notNull()
    .references(() => contacts.id),
  contactName: text("contact_name").notNull(),
  reason: text("reason", {
    enum: ["spam", "harassment", "scam", "inappropriate", "other"],
  }).notNull(),
  details: text("details"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Group video call in a room (Messenger-style, NOT a broadcast):
// everyone in the call is an equal participant — each person who taps
// the room video button joins the same call at once, with their own
// camera and microphone, and all participants see and hear each other
// in a grid. Nobody "broadcasts" and nobody waits for a turn.
// Presence: one row per user currently in the room call; the client
// refreshes lastSeenAt by polling, and rows not seen for a while are
// treated as left (and cleaned up lazily on read).
export const roomCallParticipants = pgTable("room_call_participants", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => rooms.id),
  userId: integer("user_id").notNull(),
  userName: text("user_name").notNull(),
  joinedAt: timestamp("joined_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSeenAt: timestamp("last_seen_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// WebRTC signaling for the room group call: mesh connections — every
// pair of participants has its own peer connection. A signal is an
// offer SDP, an answer SDP or an ICE candidate (payload is the SDP
// text or the candidate JSON) addressed from one participant to one
// other participant, delivered by polling.
export const roomCallSignals = pgTable("room_call_signals", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => rooms.id),
  fromUserId: integer("from_user_id").notNull(),
  toUserId: integer("to_user_id").notNull(),
  kind: text("kind", { enum: ["offer", "answer", "ice"] }).notNull(),
  payload: text("payload").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const roomMessages = pgTable("room_messages", {  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => rooms.id),
  senderUserId: integer("sender_user_id"),
  senderName: text("sender_name"),
  kind: text("kind", { enum: ["text", "gift", "media"] }).notNull(),
  body: text("body").notNull(),
  giftId: text("gift_id"),
  giftName: text("gift_name"),
  giftIcon: text("gift_icon"),
  giftCoins: integer("gift_coins"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Hotel: 30 numbered rooms (1–30) rented out as a sublet. A signed-in
// user pays 30 EUR (3 000 coins) and rents a free room for 48 hours.
// Every booking runs automatically: the room takes the payment,
// verifies it was received, and only then hands the tenant a secret
// opening code that the server generated fresh for that one rental
// (stored on the rental row below). When the rental ends or expires,
// the room closes itself, the code dies with the rental, and the next
// booking of the same room gets a brand-new code. The
// tenant can invite guests (stored as a JSON list on the rental),
// close the room to everyone else, remove guests and end the rental
// early. Everything said inside a hotel room is deleted automatically
// 24 hours after it was written (purged lazily on read/write); when a
// rental ends or expires, its remaining messages and call rows are
// wiped too, so the next tenant starts with a clean room.
// ---------------------------------------------------------------------------

export const hotelRentals = pgTable("hotel_rentals", {
  id: serial("id").primaryKey(),
  // The hotel room number, 1–30. At most one active rental per number.
  roomNumber: integer("room_number").notNull(),
  tenantUserId: integer("tenant_user_id").notNull(),
  tenantName: text("tenant_name").notNull(),
  // The secret opening code of THIS rental only, generated by the
  // server when the booking's payment was verified and revealed only
  // to the tenant. Null on rentals created before codes rotated per
  // booking — those keep the room's original fixed code (the owner's
  // PDF list) until the rental ends.
  code: text("code"),
  // JSON array of { userId, userName } — people the tenant invited.
  guestsJson: text("guests_json").notNull(),
  // When the tenant closes the room, nobody but the tenant can enter,
  // write or call in it — not even invited guests or code holders.
  closed: boolean("closed").notNull(),
  startedAt: timestamp("started_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  // The rental ends 48 hours after it started; after that the room is
  // free again and its content is wiped.
  expiresAt: timestamp("expires_at", { mode: "date", precision: 3 }).notNull(),
});

// Chat inside a hotel room. Rows older than 24 hours are deleted
// automatically (lazily, whenever the room is read or written to).
// "text" for a normal bubble, "gift" for a gift card bought from the
// gift gallery inside the room.
export const hotelMessages = pgTable("hotel_messages", {
  id: serial("id").primaryKey(),
  roomNumber: integer("room_number").notNull(),
  senderUserId: integer("sender_user_id"),
  senderName: text("sender_name"),
  kind: text("kind", { enum: ["text", "gift", "media"] }).notNull(),
  body: text("body").notNull(),
  giftId: text("gift_id"),
  giftName: text("gift_name"),
  giftIcon: text("gift_icon"),
  giftCoins: integer("gift_coins"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Group video call inside a hotel room — the same Messenger-style mesh
// model as the room call: everyone in the call is an equal participant.
// Presence rows not seen for a while are treated as left.
export const hotelCallParticipants = pgTable("hotel_call_participants", {
  id: serial("id").primaryKey(),
  roomNumber: integer("room_number").notNull(),
  userId: integer("user_id").notNull(),
  userName: text("user_name").notNull(),
  joinedAt: timestamp("joined_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSeenAt: timestamp("last_seen_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Obchod (marketplace / "sprostredkovateľ"): partner companies the
// founder made a deal with, and their products. A user converts coins
// into a shopping balance denominated in their country's currency
// (at Edie chatt's own in-app rates, stored server-side), picks a
// product and asks Edie chatt to pay the company DIRECTLY from their
// profile — the money never goes to the user's bank account. The
// founder keeps an agreed percentage of every sale (commissionPercent
// on the partner row), recorded in the commissions ledger at order
// time. Like every payment in Edie chatt, conversions and company
// payments are simulated in-app records in the trial operation
// (terms section 5) — no real money moves.
// ---------------------------------------------------------------------------

export const shopPartners = pgTable("shop_partners", {
  id: serial("id").primaryKey(),
  // The partner company's name as agreed with the founder.
  name: text("name").notNull(),
  // The company's country (Slovak display name picked by the founder).
  country: text("country").notNull(),
  // The founder's agreed cut of every sale of this company's
  // products, in whole percent (0–90).
  commissionPercent: integer("commission_percent").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const shopProducts = pgTable("shop_products", {
  id: serial("id").primaryKey(),
  partnerId: integer("partner_id")
    .notNull()
    .references(() => shopPartners.id),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category", {
    enum: ["elektronika", "oblecenie", "domacnost", "sport", "ine"],
  }).notNull(),
  // Canonical price in euro cents; the price in the buyer's currency
  // is derived from it with the in-app rate at display/order time.
  priceEurCents: integer("price_eur_cents").notNull(),
  // Optional product photo uploaded by the founder (ctx.blobs).
  imageBlobKey: text("image_blob_key"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Converted shopping money: one row per user + currency, amount in
// the currency's minor units (cents for most, whole units for
// zero-exponent currencies like HUF/ISK).
export const shopBalances = pgTable("shop_balances", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  currency: text("currency").notNull(),
  amountMinor: integer("amount_minor").notNull(),
});

// One order = one direct payment from the buyer's shopping balance
// to the partner company. Product and partner names are snapshotted
// so the order history survives the founder editing the catalog.
// Status: "paid" (the payment to the company is recorded) ->
// "delivered" (the buyer confirmed the company delivered the goods).
export const shopOrders = pgTable("shop_orders", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  productId: integer("product_id").notNull(),
  partnerId: integer("partner_id").notNull(),
  productName: text("product_name").notNull(),
  partnerName: text("partner_name").notNull(),
  priceEurCents: integer("price_eur_cents").notNull(),
  // What the buyer actually paid from their shopping balance, in
  // their currency's minor units.
  currency: text("currency").notNull(),
  amountMinor: integer("amount_minor").notNull(),
  // The founder's agreed cut of this sale, in euro cents; the rest
  // (partnerEurCents) is the company's share of the price.
  commissionEurCents: integer("commission_eur_cents").notNull(),
  partnerEurCents: integer("partner_eur_cents").notNull(),
  status: text("status", { enum: ["paid", "delivered"] }).notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// WebRTC signaling for the hotel room group call (offer/answer/ICE
// addressed from one participant to one other, delivered by polling).
export const hotelCallSignals = pgTable("hotel_call_signals", {
  id: serial("id").primaryKey(),
  roomNumber: integer("room_number").notNull(),
  fromUserId: integer("from_user_id").notNull(),
  toUserId: integer("to_user_id").notNull(),
  kind: text("kind", { enum: ["offer", "answer", "ice"] }).notNull(),
  payload: text("payload").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});


// ---------------------------------------------------------------------------
// Synced 11 Dec 2026 from the live app (hotel entry requests, virtual
// Bankomat ATM, message hide/trash, friend-request intro messages,
// profile moderation/reports). PostgreSQL versions of the live SQLite
// tables; created on Render by drizzle-pg/0002_sync_2026_12_11.sql.
// ---------------------------------------------------------------------------

export const hotelEntryRequests = pgTable("hotel_entry_requests", {
  id: serial("id").primaryKey(),
  roomNumber: integer("room_number").notNull(),
  rentalId: integer("rental_id").notNull(),
  requesterUserId: integer("requester_user_id").notNull(),
  requesterName: text("requester_name").notNull(),
  status: text("status", { enum: ["pending", "accepted", "declined"] })
    .notNull()
    .default("pending"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  decidedAt: timestamp("decided_at", { mode: "date", precision: 3 }),
});

export const atmAccounts = pgTable("atm_accounts", {
  userId: integer("user_id").primaryKey(),
  pinHash: text("pin_hash").notNull(),
  pinSalt: text("pin_salt").notNull(),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { mode: "date", precision: 3 }),
  cardBlocked: integer("card_blocked").notNull().default(0),
  unblockFailedAttempts: integer("unblock_failed_attempts")
    .notNull()
    .default(0),
  unblockLockedUntil: timestamp("unblock_locked_until", {
    mode: "date",
    precision: 3,
  }),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const atmConsents = pgTable("atm_consents", {
  userId: integer("user_id").primaryKey(),
  termsVersion: text("terms_version").notNull(),
  consentedAt: timestamp("consented_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const atmReceipts = pgTable("atm_receipts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  kind: text("kind", {
    enum: ["buy", "payout", "transfer", "statement"],
  }).notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull(),
  coinsDelta: integer("coins_delta").notNull(),
  eurCents: integer("eur_cents"),
  feeCoins: integer("fee_coins").notNull(),
  feeEurCents: integer("fee_eur_cents").notNull(),
  balanceAfterCoins: integer("balance_after_coins").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const messageHidden = pgTable("message_hidden", {
  id: serial("id").primaryKey(),
  scope: text("scope", { enum: ["chat", "room", "hotel"] }).notNull(),
  messageId: integer("message_id").notNull(),
  userId: integer("user_id").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const messageTrash = pgTable("message_trash", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  scope: text("scope", { enum: ["chat", "room", "hotel"] }).notNull(),
  messageId: integer("message_id").notNull(),
  contactName: text("contact_name"),
  senderName: text("sender_name"),
  kind: text("kind", { enum: ["text", "gift", "media"] }).notNull(),
  body: text("body").notNull(),
  giftName: text("gift_name"),
  mediaBlobKey: text("media_blob_key"),
  mediaType: text("media_type", { enum: ["photo", "video"] }),
  deletedAt: timestamp("deleted_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  expiresAt: timestamp("expires_at", { mode: "date", precision: 3 }).notNull(),
});

export const friendRequestMessages = pgTable(
  "friend_request_messages",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id").notNull(),
    senderUserId: integer("sender_user_id").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("friend_request_messages_request").on(t.requestId, t.id)],
);

export const profileModeration = pgTable(
  "profile_moderation",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    targetUserId: integer("target_user_id").notNull(),
    kind: text("kind", { enum: ["block", "restrict", "remove"] }).notNull(),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("profile_moderation_user_target").on(t.userId, t.targetUserId, t.kind),
  ],
);

export const userReports = pgTable("user_reports", {
  id: serial("id").primaryKey(),
  reporterUserId: integer("reporter_user_id").notNull(),
  reporterName: text("reporter_name").notNull(),
  targetUserId: integer("target_user_id").notNull(),
  targetName: text("target_name").notNull(),
  reason: text("reason", {
    enum: ["spam", "harassment", "scam", "inappropriate", "other"],
  }).notNull(),
  details: text("details"),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Push upozornenia (Web Push): one row per phone/browser that allowed
// notifications — push endpoint + subscription encryption keys. The
// server sends an encrypted push the moment a call starts ringing;
// the phone's service worker (client/public/sw.js) shows it.
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: timestamp("updated_at", { mode: "date", precision: 3 })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("push_subscriptions_user").on(t.userId)],
);

// Server-side key/value settings that must survive restarts but never
// leave the server. Holds the Web Push VAPID key pair (generated once
// on first use, private half included) under "pushVapidKeys" — in the
// database, not in source, so the private key is never published.
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Synced 12 Dec 2026: one friends room, live broadcasts + duels.
// PostgreSQL versions of the live SQLite tables; created on Render by
// drizzle-pg/0004_sync_2026_12_12_live.sql.
// ---------------------------------------------------------------------------

export const liveBroadcasts = pgTable("live_broadcasts", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => callSessions.id),
  hostUserId: integer("host_user_id").notNull(),
  partnerUserId: integer("partner_user_id").notNull(),
  status: text("status", { enum: ["live", "ended"] }).notNull(),
  // Every like (lajk) people send in the bottom half of the live
  // screen, counted up here so everyone sees the same total
  // (synced 12 Dec 2026, terms v24).
  likeCount: integer("like_count").notNull().default(0),
  startedAt: timestamp("started_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  endedAt: timestamp("ended_at", { mode: "date", precision: 3 }),
  lastSeenAt: timestamp("last_seen_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const liveViewers = pgTable("live_viewers", {
  id: serial("id").primaryKey(),
  liveId: integer("live_id")
    .notNull()
    .references(() => liveBroadcasts.id),
  userId: integer("user_id").notNull(),
  role: text("role", { enum: ["viewer", "guest"] })
    .notNull()
    .default("viewer"),
  joinedAt: timestamp("joined_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSeenAt: timestamp("last_seen_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const liveSignals = pgTable("live_signals", {
  id: serial("id").primaryKey(),
  liveId: integer("live_id")
    .notNull()
    .references(() => liveBroadcasts.id),
  fromUserId: integer("from_user_id").notNull(),
  toUserId: integer("to_user_id").notNull(),
  kind: text("kind", { enum: ["offer", "answer", "ice"] }).notNull(),
  payload: text("payload").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const liveComments = pgTable("live_comments", {
  id: serial("id").primaryKey(),
  liveId: integer("live_id")
    .notNull()
    .references(() => liveBroadcasts.id),
  userId: integer("user_id").notNull(),
  userName: text("user_name").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const liveGifts = pgTable(
  "live_gifts",
    {
    id: serial("id").primaryKey(),
    liveId: integer("live_id")
      .notNull()
      .references(() => liveBroadcasts.id),
    senderUserId: integer("sender_user_id").notNull(),
    senderName: text("sender_name").notNull(),
    recipientUserId: integer("recipient_user_id").notNull(),
    recipientName: text("recipient_name").notNull(),
    giftId: text("gift_id").notNull(),
    giftName: text("gift_name").notNull(),
    coins: integer("coins").notNull(),
    duelId: integer("duel_id"),
    creditCoins: integer("credit_coins"),
    creditedAt: timestamp("credited_at", { mode: "date", precision: 3 }),
    createdAt: timestamp("created_at", { mode: "date", precision: 3 })
      .notNull()
      .$defaultFn(() => new Date()),
    },
  (t) => [index("live_gifts_duel_id_idx").on(t.duelId)],
);

export const liveDuels = pgTable("live_duels", {
  id: serial("id").primaryKey(),
  liveId: integer("live_id")
    .notNull()
    .references(() => liveBroadcasts.id),
  challengerUserId: integer("challenger_user_id").notNull(),
  opponentUserId: integer("opponent_user_id").notNull(),
  durationMinutes: integer("duration_minutes").notNull(),
  status: text("status", {
    enum: ["pending", "active", "finished", "declined", "cancelled", "expired"],
  }).notNull(),
  winnerUserId: integer("winner_user_id"),
  proposedAt: timestamp("proposed_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  startedAt: timestamp("started_at", { mode: "date", precision: 3 }),
  endsAt: timestamp("ends_at", { mode: "date", precision: 3 }),
  finishedAt: timestamp("finished_at", { mode: "date", precision: 3 }),
  challengerCreditedCoins: integer("challenger_credited_coins")
    .notNull()
    .default(0),
  opponentCreditedCoins: integer("opponent_credited_coins")
    .notNull()
    .default(0),
  settledAt: timestamp("settled_at", { mode: "date", precision: 3 }),
});

export const liveProposals = pgTable("live_proposals", {
  id: serial("id").primaryKey(),
  sessionId: integer("session_id")
    .notNull()
    .references(() => callSessions.id),
  proposerUserId: integer("proposer_user_id").notNull(),
  partnerUserId: integer("partner_user_id").notNull(),
  status: text("status", {
    enum: ["pending", "consented", "accepted", "declined", "cancelled", "expired"],
  }).notNull(),
  liveId: integer("live_id").references(() => liveBroadcasts.id),
  proposedAt: timestamp("proposed_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
  respondedAt: timestamp("responded_at", { mode: "date", precision: 3 }),
});

export const liveLikes = pgTable("live_likes", {
  id: serial("id").primaryKey(),
  liveId: integer("live_id")
    .notNull()
    .references(() => liveBroadcasts.id),
  userId: integer("user_id").notNull(),
  userName: text("user_name").notNull(),
  amount: integer("amount").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", precision: 3 })
    .notNull()
    .$defaultFn(() => new Date()),
});
