"use server";

import { isIP } from "node:net";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getRooms } from "@/features/rooms/services/rooms.service";
import { dateValue } from "@/lib/calendar-dates";
import {
  maxPhoneDigits,
  maxStayNights,
  minPhoneDigits,
  stayNights,
} from "./booking-format";
import type { BookingLookupState, BookingState } from "./booking.types";
import {
  allowGuestBookingLookup,
  createBooking,
  findBookingByReference,
  findBookingsByGuestDetails,
} from "./bookings.store";
import {
  bookingPaymentPath,
  isBookingReference,
  isBookingRequestId,
} from "./booking-path";

export async function submitBooking(
  _previous: BookingState,
  form: FormData,
): Promise<BookingState> {
  const requestId = String(form.get("requestId") ?? "");
  const roomId = String(form.get("roomId") ?? "");
  const checkIn = String(form.get("checkIn") ?? "");
  const checkOut = String(form.get("checkOut") ?? "");
  const guestName = String(form.get("guestName") ?? "").trim();
  const phone = form.get("phone");
  const guests = Number(form.get("guests"));
  const nightlyPrice = Number(form.get("nightlyPrice"));
  const nights = stayNights(checkIn, checkOut);

  if (!isBookingRequestId(requestId)) {
    return { status: "error", message: "กรุณาเปิดหน้าเว็บใหม่ก่อนส่งการจอง" };
  }
  if (!Number.isInteger(nights) || nights < 1 || nights > maxStayNights) {
    return {
      status: "error",
      message: `กรุณาระบุวันที่เข้าพักและออกให้ถูกต้อง (1–${maxStayNights} คืน)`,
    };
  }
  if (guestName.length < 2 || guestName.length > 100) {
    return { status: "error", message: "กรุณากรอกชื่อผู้จอง" };
  }
  if (
    typeof phone !== "string" ||
    phone.length < minPhoneDigits ||
    phone.length > maxPhoneDigits ||
    /[^0-9]/.test(phone)
  ) {
    return {
      status: "error",
      message: `กรุณากรอกเบอร์โทรศัพท์เป็นตัวเลข ${minPhoneDigits}–${maxPhoneDigits} หลัก`,
    };
  }

  try {
    const rooms = await getRooms();
    const room = rooms.find((item) => item.id === roomId);
    if (!room || !Number.isInteger(guests) || guests < 1) {
      return { status: "error", message: "กรุณาเลือกห้องและจำนวนผู้เข้าพักให้ถูกต้อง" };
    }

    const result = await createBooking(room, {
      requestId,
      checkIn,
      checkOut,
      nights,
      nightlyPrice,
      guests,
      guestName,
      phone,
    });
    if (result.status === "error") return result;
  } catch (error) {
    console.error(
      "Booking submission failed",
      error instanceof Error ? error.name : "Unknown error",
    );
    return { status: "error", message: "บันทึกการจองไม่สำเร็จ กรุณาลองอีกครั้ง" };
  }
  redirect(bookingPaymentPath(requestId));
}

export async function lookupBooking(
  _previous: BookingLookupState,
  form: FormData,
): Promise<BookingLookupState> {
  try {
    const method = form.get("method");
    if (method === "name" || method === "phone") {
      return await lookupByGuestDetails(form, method);
    }

    const input = form.get("reference");
    const reference =
      typeof input === "string" ? input.trim().toUpperCase() : "";
    if (!isBookingReference(reference)) {
      return {
        status: "error",
        message: "กรุณากรอกเลข Booking ให้ครบตามรูปแบบ LT-XXXXXXXXXXXX",
      };
    }

    const booking = await findBookingByReference(reference);
    return booking
      ? { status: "found", bookings: [booking] }
      : {
          status: "error",
          message: "ไม่พบรายการจอง กรุณาตรวจสอบเลข Booking อีกครั้ง",
        };
  } catch {
    return {
      status: "error",
      message: "ค้นหารายการจองไม่สำเร็จ กรุณาลองใหม่ภายหลัง",
    };
  }
}

async function lookupByGuestDetails(
  form: FormData,
  method: "name" | "phone",
): Promise<BookingLookupState> {
  const nameInput = form.get("guestName");
  const guestName = typeof nameInput === "string" ? nameInput.trim() : "";
  const phone = form.get("phone");
  const checkIn = form.get("checkIn");
  const matchPhoneSuffix = method === "name";
  if (guestName.length < 2 || guestName.length > 100) {
    return { status: "error", message: "กรุณากรอกชื่อและนามสกุลตามที่ใช้จอง" };
  }
  if (
    typeof phone !== "string" ||
    /[^0-9]/.test(phone) ||
    (matchPhoneSuffix
      ? phone.length !== 4
      : phone.length < minPhoneDigits || phone.length > maxPhoneDigits)
  ) {
    return {
      status: "error",
      message: matchPhoneSuffix
        ? "กรุณากรอกเลขท้ายเบอร์โทรศัพท์ 4 หลัก"
        : "กรุณากรอกเบอร์โทรศัพท์ที่ใช้จอง",
    };
  }
  if (
    typeof checkIn !== "string" ||
    !Number.isFinite(dateValue(checkIn)) ||
    checkIn.startsWith("0000-")
  ) {
    return { status: "error", message: "กรุณาเลือกวันเช็กอินที่ใช้จอง" };
  }

  const ip = (await headers())
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  const clientKey = process.env.VERCEL && ip && isIP(ip) ? ip : "local";
  if (!(await allowGuestBookingLookup(clientKey))) {
    return { status: "error", message: "ค้นหาหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่" };
  }

  const bookings = await findBookingsByGuestDetails(
    guestName,
    phone,
    checkIn,
    matchPhoneSuffix,
  );
  return bookings.length
    ? { status: "found", bookings }
    : {
        status: "error",
        message: "ไม่พบรายการจองที่ยืนยันแล้ว กรุณาตรวจสอบข้อมูลที่ใช้จอง",
      };
}
