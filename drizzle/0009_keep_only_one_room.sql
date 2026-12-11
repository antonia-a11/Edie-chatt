CREATE TEMP TABLE keep_room AS
SELECT id FROM rooms
ORDER BY
  COALESCE((SELECT MAX(rm.created_at) FROM room_messages rm WHERE rm.room_id = rooms.id), rooms.created_at) DESC,
  (rooms.visibility = 'public') DESC,
  rooms.id ASC
LIMIT 1;
--> statement-breakpoint
DELETE FROM room_messages WHERE room_id NOT IN (SELECT id FROM keep_room);
--> statement-breakpoint
DELETE FROM room_members WHERE room_id NOT IN (SELECT id FROM keep_room);
--> statement-breakpoint
DELETE FROM room_follows WHERE room_id NOT IN (SELECT id FROM keep_room);
--> statement-breakpoint
DELETE FROM rooms WHERE id NOT IN (SELECT id FROM keep_room);
--> statement-breakpoint
UPDATE rooms SET visibility = 'public', invite_code = NULL;
--> statement-breakpoint
DROP TABLE keep_room;
