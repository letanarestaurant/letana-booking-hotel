import {
  dateValue,
  dayInMilliseconds,
  shiftCalendarMonth,
} from "@/lib/calendar-dates";

export const maxStayNights = 365;
export const maxAdvanceBookingMonths = 32_767;
export const minPhoneDigits = 8;
export const maxPhoneDigits = 10;
export const bookingPaymentMinutes = 15;

const thaiDate = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const baht = new Intl.NumberFormat("th-TH", {
  style: "currency",
  currency: "THB",
  maximumFractionDigits: 0,
});
const thaiTime = new Intl.DateTimeFormat("th-TH", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "Asia/Bangkok",
});

export function hotelToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function stayNights(checkIn: string, checkOut: string) {
  return (dateValue(checkOut) - dateValue(checkIn)) / dayInMilliseconds;
}

export function lastBookableCheckIn(today: string, months: number | null) {
  if (months === null) return undefined;

  const lastDay = shiftCalendarMonth(dateValue(today), months);
  return new Date(lastDay).toISOString().slice(0, 10);
}

export function formatStayDate(date: string) {
  return thaiDate.format(dateValue(date));
}

export function formatBaht(amount: number) {
  return baht.format(amount);
}

export function formatPaymentDeadline(date: Date) {
  return thaiTime.format(date);
}
