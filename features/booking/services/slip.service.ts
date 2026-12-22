import "server-only";

import sharp from "sharp";
import {
  isEasySlipConfigured,
  verifyEasySlip,
} from "@/lib/api/easyslip-client";
import type { SlipProblem } from "../slip.types";
import {
  confirmVerifiedSlip,
  finishSlipCheck,
  saveManualSlip,
  startSlipCheck,
} from "../slips.store";

const formats = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
} as const;

async function queueManualSlip(
  requestId: string,
  image: File,
  checkUntil?: string,
): Promise<SlipProblem | undefined> {
  const bytes = await image.arrayBuffer();
  let reviewImage: Buffer;
  try {
    reviewImage = await sharp(bytes, {
      limitInputPixels: 40_000_000,
    })
      .rotate()
      .resize(1800, 1800, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 90 })
      .toBuffer();
  } catch {
    return "invalidImage";
  }

  if (!(await saveManualSlip(requestId, reviewImage, checkUntil)))
    return "missing";
}

export async function checkBookingSlip(
  requestId: string,
  slip: File,
): Promise<SlipProblem | undefined> {
  if (slip.size < 1 || slip.size > 4_000_000) return "invalidImage";

  let image: File;
  try {
    const bytes = await slip.arrayBuffer();
    const { format } = await sharp(bytes, {
      limitInputPixels: 40_000_000,
    }).metadata();
    if (!format || !Object.hasOwn(formats, format)) return "invalidImage";
    image = new File([bytes], `slip.${format}`, {
      type: formats[format as keyof typeof formats],
    });
  } catch {
    return "invalidImage";
  }

  try {
    if (!isEasySlipConfigured()) return await queueManualSlip(requestId, image);

    const target = await startSlipCheck(requestId);
    if (target.state === "confirmed" || target.state === "cancelled") return;
    if (target.state !== "ready")
      return target.state === "missing" ? "missing" : "waiting";

    const { reference, total, createdAt, paymentDueAt, checkUntil } =
      target.booking;
    try {
      const result = await verifyEasySlip(image, reference, total);
      if (result.status === "pending" || result.status === "unavailable")
        return await queueManualSlip(requestId, image, checkUntil);
      if (result.status !== "verified") return result.status;

      // Bank slips may record whole seconds while bookings have milliseconds.
      const bookingSecond = Math.floor(createdAt.getTime() / 1000) * 1000;
      const transferTime = result.transfer.time.getTime();
      if (
        transferTime < bookingSecond ||
        transferTime > Date.now() + 60_000 ||
        (paymentDueAt && transferTime >= paymentDueAt.getTime())
      )
        return "transferTime";

      const outcome = await confirmVerifiedSlip(
        reference,
        requestId,
        result.transfer,
      );
      if (outcome === "confirmed" || outcome === "cancelled") return;
      return outcome === "duplicate" ? "duplicate" : "missing";
    } finally {
      await finishSlipCheck(requestId, checkUntil);
    }
  } catch {
    console.error("Could not complete booking slip verification");
    return "unavailable";
  }
}
