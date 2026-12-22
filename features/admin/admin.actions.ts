"use server";

import { redirect } from "next/navigation";
import sharp from "sharp";
import { maxAdvanceBookingMonths } from "@/features/booking/booking-format";
import { isBookingReference } from "@/features/booking/booking-path";
import {
  saveBookingSettings,
  updateBookingStatus,
} from "@/features/booking/bookings.store";
import { maxRoomPhotoUploadBytes } from "@/features/rooms/rooms.types";
import { getRooms } from "@/features/rooms/services/rooms.service";
import {
  listStoredRoomTypes,
  saveRoomType,
} from "@/features/rooms/rooms.store";
import { saveCoverPhoto } from "@/lib/db/hotel-images";
import { requireAdmin, signInAdmin, signOutAdmin } from "./services/admin-auth";

export async function loginAdmin(form: FormData) {
  const password = form.get("password");
  if (
    typeof password !== "string" ||
    password.length > 512 ||
    !(await signInAdmin(password))
  ) {
    redirect("/admin?login=error");
  }
  redirect("/admin");
}

export async function logoutAdmin() {
  await signOutAdmin();
  redirect("/admin");
}

export async function saveSettings(form: FormData) {
  await requireAdmin();
  const file = form.get("paymentQr");
  const removeQr = form.get("removeQr") === "on";
  const isOpen = form.get("isOpen") === "on";
  const monthsInput = form.get("advanceBookingMonths");
  let advanceBookingMonths: number | null | undefined;
  if (monthsInput !== null) {
    if (typeof monthsInput !== "string")
      redirect("/admin?settings=invalid-months#booking-settings");

    const months = monthsInput.trim();
    advanceBookingMonths = months === "" ? null : Number(months);
    if (
      advanceBookingMonths !== null &&
      (!/^\d+$/.test(months) || advanceBookingMonths > maxAdvanceBookingMonths)
    ) {
      redirect("/admin?settings=invalid-months#booking-settings");
    }
  }
  let qrImage: Buffer | null = null;

  if (file instanceof File && file.size > 0) {
    if (file.size > 1024 * 1024 || removeQr)
      redirect("/admin?settings=invalid-image");

    try {
      const image = sharp(Buffer.from(await file.arrayBuffer()), {
        limitInputPixels: 16_000_000,
      });
      const { format } = await image.metadata();
      if (format !== "png" && format !== "jpeg")
        throw new Error("Unsupported QR image format");
      qrImage = await image
        .rotate()
        .resize(960, 960, { fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer();
    } catch {
      redirect("/admin?settings=invalid-image");
    }
  }

  await saveBookingSettings(isOpen, qrImage, removeQr, advanceBookingMonths);
  redirect("/admin?settings=saved");
}

async function readHotelPhoto(file: FormDataEntryValue | null, width: number) {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > 4_000_000) throw new Error("Photo is too large");

  const image = sharp(Buffer.from(await file.arrayBuffer()), {
    limitInputPixels: 40_000_000,
  });
  const { format } = await image.metadata();
  if (format !== "jpeg" && format !== "png" && format !== "webp") {
    throw new Error("Unsupported photo format");
  }
  return image
    .rotate()
    .resize(width, width, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}

export async function updateCoverPhoto(form: FormData) {
  await requireAdmin();
  const remove = form.get("removeCover") === "on";
  let photo: Buffer | null;
  try {
    photo = await readHotelPhoto(form.get("coverPhoto"), 1600);
  } catch {
    redirect("/admin?cover=invalid-image#appearance");
  }
  if (Boolean(photo) === remove)
    redirect("/admin?cover=choose-image#appearance");
  await saveCoverPhoto(photo);
  redirect("/admin?cover=saved#appearance");
}

export async function updateRoomType(form: FormData) {
  await requireAdmin();
  const existingId = String(form.get("id") ?? "");
  const id = existingId || String(form.get("draftId") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const price = Number(form.get("price"));
  const maxGuests = Number(form.get("maxGuests"));
  const inventoryInput = form.get("inventory");
  const inventory = Number(inventoryInput);
  const remove = form
    .getAll("removeRoomPhoto")
    .filter(
      (version): version is string =>
        typeof version === "string" &&
        /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(version),
    );
  const hideSample = form.get("hideRoomSample") === "on";

  if (!/^[a-z0-9-]{1,80}$/i.test(id))
    redirect("/admin?room=invalid#room-types");

  const editor = existingId ? `edit-${existingId}` : "create";
  const returnTo = (result: string) =>
    `/admin?room=${result}&edit=${editor}#room-${editor}`;
  if (
    !name ||
    name.length > 100 ||
    description.length > 500 ||
    !Number.isInteger(price) ||
    price < 1 ||
    price > 1_000_000 ||
    !Number.isInteger(maxGuests) ||
    maxGuests < 1 ||
    maxGuests > 30 ||
    typeof inventoryInput !== "string" ||
    !/^\d+$/.test(inventoryInput) ||
    !Number.isInteger(inventory) ||
    inventory > 2_147_483_647
  )
    redirect(returnTo("invalid"));

  if (existingId) {
    const rooms = await getRooms().catch(listStoredRoomTypes);
    if (!rooms.some((room) => room.id === existingId))
      redirect("/admin?room=unavailable#room-types");
  } else if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    redirect(returnTo("invalid"));
  }

  const files = form
    .getAll("roomPhoto")
    .filter((file): file is File => file instanceof File && file.size > 0);
  if (
    files.reduce((size, file) => size + file.size, 0) > maxRoomPhotoUploadBytes
  )
    redirect(returnTo("photos-too-large"));

  const add: Buffer[] = [];
  try {
    for (const file of files) {
      const photo = await readHotelPhoto(file, 1000);
      if (photo) add.push(photo);
    }
  } catch {
    redirect(returnTo("invalid-image"));
  }

  await saveRoomType(
    { id, name, description, price, maxGuests, inventory },
    { add, remove, hideSample },
    Boolean(existingId),
  );
  redirect(
    existingId
      ? returnTo("saved")
      : `/admin?room=created&edit=edit-${id}#room-edit-${id}`,
  );
}

export async function changeBookingStatus(form: FormData) {
  await requireAdmin();
  const reference = form.get("reference");
  const status = form.get("status");
  if (
    typeof reference !== "string" ||
    !isBookingReference(reference) ||
    (status !== "confirmed" && status !== "cancelled")
  ) {
    redirect("/admin?booking=unavailable#reservations");
  }

  const updated = await updateBookingStatus(reference, status);
  redirect(`/admin?booking=${updated ? "saved" : "unavailable"}#reservations`);
}
