import "server-only";

import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

export async function saveCoverPhoto(photo: Buffer | null) {
  const db = await getDatabase();
  await db.query(
    "UPDATE booking_settings SET hero_image = $1, hero_image_version = $2 WHERE id = 1",
    [photo, photo ? randomUUID() : null],
  );
}

export async function findHotelPhoto(version: string) {
  const db = await getDatabase();
  const { rows } = await db.query<{ photo: Uint8Array }>(
    `SELECT hero_image AS photo FROM booking_settings WHERE hero_image_version = $1
      UNION ALL
      SELECT photo FROM hotel_room_types WHERE photo_version = $1
      UNION ALL
      SELECT photo FROM hotel_room_photos WHERE version = $1
      LIMIT 1`,
    [version],
  );
  return rows[0]?.photo;
}
