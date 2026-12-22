import "server-only";

import { type DatabaseQuery, getDatabase } from "@/lib/db/database";
import type { BookingStatus } from "./booking.types";
import type { VerifiedTransfer } from "./slip.types";

type CheckTarget = {
  reference: string;
  total: number;
  createdAt: Date;
  paymentDueAt: Date | null;
  checkUntil: string;
};
type SlipCheck =
  | { state: "ready"; booking: CheckTarget }
  | { state: BookingStatus | "missing" };

export async function saveManualSlip(
  requestId: string,
  image: Buffer,
  checkUntil?: string,
) {
  const db = await getDatabase();
  const { rows } = await db.query(
    `WITH pending AS (
        UPDATE bookings SET payment_review_at = statement_timestamp()
        WHERE request_id = $1 AND status = 'pending'
          AND CASE WHEN $3::timestamptz IS NOT NULL THEN slip_check_after = $3::timestamptz
            ELSE payment_due_at IS NULL OR payment_due_at > statement_timestamp() END
        RETURNING reference
      )
      INSERT INTO manual_booking_slips (booking_reference, image)
      SELECT reference, $2::bytea FROM pending
      ON CONFLICT (booking_reference) DO UPDATE SET image = EXCLUDED.image
      RETURNING booking_reference`,
    [requestId, image, checkUntil ?? null],
  );
  return rows.length === 1;
}

export async function findManualSlip(reference: string) {
  const db = await getDatabase();
  const { rows } = await db.query<{ image: Uint8Array }>(
    "SELECT image FROM manual_booking_slips WHERE booking_reference = $1",
    [reference],
  );
  return rows.at(0)?.image;
}

export async function removeManualSlip(
  client: DatabaseQuery,
  reference: string,
) {
  await client.query(
    "DELETE FROM manual_booking_slips WHERE booking_reference = $1",
    [reference],
  );
}

export async function startSlipCheck(requestId: string): Promise<SlipCheck> {
  const db = await getDatabase();
  const {
    rows: [booking],
  } = await db.query<CheckTarget>(
    `UPDATE bookings SET slip_check_after = statement_timestamp() + interval '15 seconds'
      WHERE request_id = $1 AND status = 'pending'
        AND (payment_due_at IS NULL OR payment_due_at > statement_timestamp())
        AND (slip_check_after IS NULL OR slip_check_after <= statement_timestamp())
      RETURNING reference, total, created_at AS "createdAt", payment_due_at AS "paymentDueAt",
        slip_check_after::text AS "checkUntil"`,
    [requestId],
  );
  if (booking) return { state: "ready", booking };

  const { rows } = await db.query<{ status: BookingStatus }>(
    "SELECT status FROM bookings WHERE request_id = $1",
    [requestId],
  );
  return { state: rows.at(0)?.status ?? "missing" };
}

export async function finishSlipCheck(requestId: string, checkUntil: string) {
  const db = await getDatabase();
  // Only an in-flight check can extend the room hold past the payment deadline.
  await db.query(
    `UPDATE bookings SET slip_check_after = payment_due_at
      WHERE request_id = $1 AND status = 'pending' AND payment_review_at IS NULL
        AND slip_check_after = $2::timestamptz AND payment_due_at < slip_check_after`,
    [requestId, checkUntil],
  );
}

export async function confirmVerifiedSlip(
  reference: string,
  requestId: string,
  transfer: VerifiedTransfer,
) {
  const db = await getDatabase();
  return db.transaction(async (client) => {
    const { rows } = await client.query<{ status: BookingStatus }>(
      "SELECT status FROM bookings WHERE reference = $1 AND request_id = $2 FOR UPDATE",
      [reference, requestId],
    );
    const booking = rows.at(0);
    if (booking?.status !== "pending") return booking?.status ?? "missing";

    const {
      rows: [slip],
    } = await client.query(
      `INSERT INTO verified_booking_slips (booking_reference, sender_bank, transfer_reference, transferred_at)
        VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING booking_reference`,
      [reference, transfer.senderBank, transfer.reference, transfer.time],
    );
    if (!slip) return "duplicate";

    await client.query(
      "UPDATE bookings SET status = 'confirmed' WHERE reference = $1",
      [reference],
    );
    await removeManualSlip(client, reference);
    return "confirmed";
  });
}
