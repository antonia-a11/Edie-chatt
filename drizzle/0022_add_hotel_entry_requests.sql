CREATE TABLE `hotel_entry_requests` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `room_number` integer NOT NULL,
  `rental_id` integer NOT NULL,
  `requester_user_id` integer NOT NULL,
  `requester_name` text NOT NULL,
  `status` text DEFAULT 'pending' NOT NULL,
  `created_at` integer NOT NULL,
  `decided_at` integer
);
