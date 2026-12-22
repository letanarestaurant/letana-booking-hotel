import "server-only";

import { randomUUID } from "node:crypto";
import { type DatabaseQuery, getDatabase } from "@/lib/db/database";
import type { Room } from "./rooms.types";

type StoredRoom = Room & { hideSamplePhoto: boolean };

const roomColumns = `id, name, description, price, max_guests AS "maxGuests",
  inventory`;

export async function listStoredRoomTypes() {
  const db = await getDatabase();
  const { rows } = await db.query<StoredRoom>(
    `SELECT ${roomColumns}, hide_sample_photo AS "hideSamplePhoto",
      array_remove(ARRAY[photo_version::text], NULL) || ARRAY(
        SELECT version::text FROM hotel_room_photos WHERE room_id = room.id ORDER BY position
      ) AS "photoVersions"
      FROM hotel_room_types AS room ORDER BY created_at, id`,
  );
  return rows;
}

export async function getStoredRoomType(client: DatabaseQuery, id: string) {
  const { rows } = await client.query<Room>(
    `SELECT ${roomColumns} FROM hotel_room_types WHERE id = $1`,
    [id],
  );
  return rows[0];
}

export async function saveRoomType(
  room: Room,
  photos: { add: Buffer[]; remove: string[]; hideSample: boolean },
  isEdit: boolean,
) {
  const db = await getDatabase();
  await db.transaction(async (client) => {
    // Use the same lock as booking creation so prices and inventory are committed in order.
    await client.query(
      "SELECT id FROM booking_settings WHERE id = 1 FOR UPDATE",
    );
    const hideSample =
      photos.add.length > 0
        ? false
        : photos.hideSample || photos.remove.length > 0
          ? true
          : null;
    const { rows } = await client.query(
      `INSERT INTO hotel_room_types
        (id, name, description, price, max_guests, inventory, hide_sample_photo)
        VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::boolean, false))
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, description = EXCLUDED.description, price = EXCLUDED.price,
          max_guests = EXCLUDED.max_guests, inventory = EXCLUDED.inventory,
          photo = CASE WHEN hotel_room_types.photo_version = ANY($8::uuid[])
            THEN NULL ELSE hotel_room_types.photo END,
          photo_version = CASE WHEN hotel_room_types.photo_version = ANY($8::uuid[])
            THEN NULL ELSE hotel_room_types.photo_version END,
          hide_sample_photo = COALESCE($7::boolean, hotel_room_types.hide_sample_photo)
        WHERE $9 RETURNING id`,
      [
        room.id,
        room.name,
        room.description,
        room.price,
        room.maxGuests,
        room.inventory,
        hideSample,
        photos.remove,
        isEdit,
      ],
    );
    if (!rows.length) return;

    if (photos.remove.length) {
      await client.query(
        "DELETE FROM hotel_room_photos WHERE room_id = $1 AND version = ANY($2::uuid[])",
        [room.id, photos.remove],
      );
    }
    for (const photo of photos.add) {
      await client.query(
        `INSERT INTO hotel_room_photos (room_id, version, photo)
          SELECT $1, $2::uuid, $3::bytea
          WHERE NOT EXISTS (SELECT 1 FROM hotel_room_types WHERE id = $1 AND photo = $3::bytea)
            AND NOT EXISTS (SELECT 1 FROM hotel_room_photos WHERE room_id = $1 AND photo = $3::bytea)`,
        [room.id, randomUUID(), photo],
      );
    }
  });
}
