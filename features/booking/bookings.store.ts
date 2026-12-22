import "server-only";

import { randomBytes } from "node:crypto";
import { getStoredRoomType } from "@/features/rooms/rooms.store";
import type { Room } from "@/features/rooms/rooms.types";
import { type DatabaseQuery, getDatabase } from "@/lib/db/database";
import {
  bookingPaymentMinutes,
  formatStayDate,
  hotelToday,
  lastBookableCheckIn,
} from "./booking-format";
import type {
  BookingError,
  BookingInput,
  BookingLookup,
  BookingStatus,
} from "./booking.types";
import { removeManualSlip } from "./slips.store";

type Settings = {
  isOpen: boolean;
  hasQr: boolean;
  heroImageVersion: string | null;
  advanceBookingMonths: number | null;
};
type BookingStay = {
  roomName: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  total: number;
  status: BookingStatus;
};
type BookingRow = BookingStay & {
  status: Exclude<BookingStatus, "cancelled">;
  reference: string;
  guestName: string;
  phone: string;
};

const stayColumns = `room_name AS "roomName", check_in::text AS "checkIn",
  check_out::text AS "checkOut", guests, total, status`;
const settingsSelect = `SELECT is_open AS "isOpen", qr_image IS NOT NULL AS "hasQr",
  hero_image_version::text AS "heroImageVersion", advance_booking_months AS "advanceBookingMonths"
  FROM booking_settings WHERE id = 1`;

async function cancelExpiredBookings(
  client: DatabaseQuery,
  {
    requestId,
    reference,
    roomId,
  }: { requestId?: string; reference?: string; roomId?: string } = {},
) {
  await client.query(
    `WITH expired AS (
      SELECT reference FROM bookings
      WHERE status = 'pending' AND payment_review_at IS NULL
        AND payment_due_at <= statement_timestamp()
        AND (slip_check_after IS NULL OR slip_check_after <= statement_timestamp())
        AND ($1::uuid IS NULL OR request_id = $1) AND ($2::text IS NULL OR reference = $2)
        AND ($3::text IS NULL OR room_id = $3)
      ORDER BY reference FOR UPDATE
    )
    UPDATE bookings SET status = 'cancelled', payment_expired = true
    FROM expired WHERE bookings.reference = expired.reference`,
    [requestId ?? null, reference ?? null, roomId ?? null],
  );
}

export async function getBookingSettings() {
  const db = await getDatabase();
  const { rows } = await db.query<Settings>(settingsSelect);
  return rows[0];
}

export async function saveBookingSettings(
  isOpen: boolean,
  qrImage: Buffer | null,
  removeQr: boolean,
  advanceBookingMonths?: number | null,
) {
  const db = await getDatabase();
  await db.query(
    `UPDATE booking_settings SET is_open = $1,
      qr_image = CASE WHEN $2::bytea IS NOT NULL THEN $2::bytea WHEN $3 THEN NULL ELSE qr_image END,
      advance_booking_months = CASE WHEN $5 THEN $4::smallint ELSE advance_booking_months END
      WHERE id = 1`,
    [
      isOpen,
      qrImage,
      removeQr,
      advanceBookingMonths ?? null,
      advanceBookingMonths !== undefined,
    ],
  );
}

export async function getPaymentQr() {
  const db = await getDatabase();
  const { rows } = await db.query<{ qr_image: Uint8Array | null }>(
    "SELECT qr_image FROM booking_settings WHERE id = 1",
  );
  return rows[0].qr_image;
}

export async function findBookingForPayment(requestId: string) {
  const db = await getDatabase();
  await cancelExpiredBookings(db, { requestId });
  const { rows } = await db.query<
    BookingStay & {
      reference: string | null;
      hasQr: boolean;
      hasManualSlip: boolean;
      paymentDueAt: Date | null;
      paymentExpiresAt: Date | null;
      paymentExpired: boolean;
    }
  >(
    `SELECT ${stayColumns}, CASE WHEN status = 'confirmed' THEN reference END AS reference,
      EXISTS (SELECT 1 FROM booking_settings WHERE id = 1 AND qr_image IS NOT NULL) AS "hasQr",
      EXISTS (SELECT 1 FROM manual_booking_slips WHERE booking_reference = bookings.reference) AS "hasManualSlip",
      payment_due_at AS "paymentDueAt", payment_expired AS "paymentExpired",
      CASE WHEN payment_due_at IS NOT NULL AND payment_review_at IS NULL
        THEN GREATEST(payment_due_at, slip_check_after) END AS "paymentExpiresAt"
      FROM bookings WHERE request_id = $1`,
    [requestId],
  );
  return rows.at(0);
}

export async function findBookingByReference(
  reference: string,
): Promise<BookingLookup | undefined> {
  const db = await getDatabase();
  const {
    rows: [booking],
  } = await db.query<
    Pick<BookingStay, "roomName" | "checkIn" | "checkOut" | "guests"> & {
      reference: string;
      status: "confirmed" | "cancelled";
    }
  >(
    `SELECT reference, status, room_name AS "roomName", check_in::text AS "checkIn",
      check_out::text AS "checkOut", guests
      FROM bookings WHERE reference = $1 AND status IN ('confirmed', 'cancelled')`,
    [reference],
  );
  if (!booking) return;
  return booking.status === "cancelled"
    ? { reference, status: "cancelled" }
    : { ...booking, status: "confirmed" };
}

export async function allowGuestBookingLookup(clientKey: string) {
  const db = await getDatabase();
  const limit = 12;
  const {
    rows: [rate],
  } = await db.query<{ attempts: number }>(
    `INSERT INTO booking_lookup_attempts (client_key, attempts, expires_at)
      VALUES ($1, 1, now() + interval '15 minutes')
      ON CONFLICT (client_key) DO UPDATE
      SET attempts = CASE WHEN booking_lookup_attempts.expires_at <= now()
          THEN 1 ELSE LEAST(booking_lookup_attempts.attempts + 1, $2::integer + 1) END,
        expires_at = CASE WHEN booking_lookup_attempts.expires_at <= now()
          THEN EXCLUDED.expires_at ELSE booking_lookup_attempts.expires_at END
      RETURNING attempts`,
    [clientKey, limit],
  );
  if (rate.attempts === 1) {
    await db.query(
      "DELETE FROM booking_lookup_attempts WHERE expires_at <= now()",
    );
  }
  return rate.attempts <= limit;
}

export async function findBookingsByGuestDetails(
  guestName: string,
  phone: string,
  checkIn: string,
  matchPhoneSuffix: boolean,
): Promise<BookingLookup[]> {
  const db = await getDatabase();
  const { rows } = await db.query<
    Extract<BookingLookup, { status: "confirmed" }>
  >(
    `WITH matches AS (
      SELECT ${stayColumns}, reference, phone, created_at FROM bookings
      WHERE status = 'confirmed' AND check_in = $1::date
        AND lower(regexp_replace(btrim(guest_name), '[[:space:]]+', ' ', 'g'))
          = lower(regexp_replace($2::text, '[[:space:]]+', ' ', 'g'))
        AND CASE WHEN $4::boolean THEN right(phone, 4) ELSE phone END = $3
    )
    SELECT reference, status, "roomName", "checkIn", "checkOut", guests FROM matches
    WHERE NOT $4::boolean OR (SELECT count(DISTINCT phone) FROM matches) = 1
    ORDER BY created_at DESC, reference`,
    [checkIn, guestName, phone, matchPhoneSuffix],
  );
  return rows;
}

export async function createBooking(
  selectedRoom: Room,
  input: BookingInput,
): Promise<{ status: "success" } | BookingError> {
  const db = await getDatabase();
  return db.transaction(async (client) => {
    // Keep the availability check and insert atomic across users and server instances.
    const {
      rows: [settings],
    } = await client.query<Settings>(`${settingsSelect} FOR UPDATE`);
    const {
      rows: [prior],
    } = await client.query("SELECT 1 FROM bookings WHERE request_id = $1", [
      input.requestId,
    ]);
    if (prior) return { status: "success" };

    if (!settings.isOpen) {
      return {
        status: "error",
        message: "โรงแรมปิดรับจองชั่วคราว กรุณาลองใหม่ภายหลัง",
      };
    }

    const today = hotelToday();
    if (input.checkIn < today) {
      return { status: "error", message: "กรุณาเลือกวันเช็กอินตั้งแต่วันนี้เป็นต้นไป" };
    }

    const lastCheckIn = lastBookableCheckIn(
      today,
      settings.advanceBookingMonths,
    );
    if (lastCheckIn && input.checkIn > lastCheckIn) {
      return {
        status: "error",
        message: `จองล่วงหน้าได้ถึงวันที่ ${formatStayDate(lastCheckIn)} กรุณาเลือกวันเช็กอินใหม่`,
      };
    }

    const room =
      (await getStoredRoomType(client, selectedRoom.id)) ?? selectedRoom;
    if (room.price !== input.nightlyPrice) {
      return {
        status: "error",
        message: "ราคาห้องพักเปลี่ยนแล้ว กรุณาโหลดหน้าใหม่เพื่อตรวจสอบราคาก่อนจอง",
      };
    }

    if (input.guests > room.maxGuests) {
      return {
        status: "error",
        message: "จำนวนผู้เข้าพักเกินที่ห้องนี้รองรับ กรุณาโหลดหน้าใหม่และเลือกอีกครั้ง",
      };
    }

    if (room.inventory === 0) {
      return { status: "error", message: "ห้องประเภทนี้ไม่เปิดให้จองในขณะนี้" };
    }

    await cancelExpiredBookings(client, { roomId: room.id });
    const {
      rows: [full],
    } = await client.query(
      `SELECT 1 FROM generate_series(0, $3::int - 1) AS stay(day_offset)
        JOIN bookings b ON b.room_id = $1 AND b.status IN ('pending', 'confirmed')
          AND b.check_in <= $2::date + stay.day_offset AND b.check_out > $2::date + stay.day_offset
        GROUP BY stay.day_offset HAVING COUNT(*) >= $4::int LIMIT 1`,
      [room.id, input.checkIn, input.nights, room.inventory],
    );
    if (full) {
      return {
        status: "error",
        message: "ห้องเต็มในช่วงวันที่เลือก กรุณาเปลี่ยนวันหรือประเภทห้อง",
      };
    }

    const reference = `LT-${randomBytes(6).toString("hex").toUpperCase()}`;
    await client.query(
      `INSERT INTO bookings
        (reference, request_id, room_id, room_name, check_in, check_out, guests, guest_name, phone, total,
          created_at, payment_due_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
          statement_timestamp(), statement_timestamp() + $11::integer * interval '1 minute')`,
      [
        reference,
        input.requestId,
        room.id,
        room.name,
        input.checkIn,
        input.checkOut,
        input.guests,
        input.guestName,
        input.phone,
        room.price * input.nights,
        bookingPaymentMinutes,
      ],
    );
    return { status: "success" };
  });
}

export async function listRecentBookings() {
  const db = await getDatabase();
  await cancelExpiredBookings(db);
  const { rows } = await db.query<
    BookingRow & {
      verifiedByEasySlip: boolean;
      hasManualSlip: boolean;
      paymentDueAt: Date | null;
    }
  >(
    `SELECT reference, ${stayColumns}, guest_name AS "guestName", phone,
      payment_due_at AS "paymentDueAt", EXISTS(
      SELECT 1 FROM verified_booking_slips WHERE booking_reference = bookings.reference
    ) AS "verifiedByEasySlip", EXISTS (
      SELECT 1 FROM manual_booking_slips WHERE booking_reference = bookings.reference
    ) AS "hasManualSlip" FROM bookings WHERE status IN ('pending', 'confirmed')
    ORDER BY created_at DESC LIMIT 100`,
  );
  return rows;
}

export async function updateBookingStatus(
  reference: string,
  status: "confirmed" | "cancelled",
) {
  const db = await getDatabase();
  return db.transaction(async (client) => {
    await cancelExpiredBookings(client, { reference });
    const { rows } = await client.query(
      `UPDATE bookings SET status = $2
      WHERE reference = $1 AND (status = 'pending' OR (status = 'confirmed' AND $2 = 'cancelled'))
        AND ($2 = 'cancelled' OR payment_due_at IS NULL OR payment_due_at > statement_timestamp()
          OR payment_review_at IS NOT NULL)
      RETURNING reference`,
      [reference, status],
    );
    if (rows.length === 0) return false;
    await removeManualSlip(client, reference);
    return true;
  });
}
