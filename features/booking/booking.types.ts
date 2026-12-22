export type BookingInput = {
  requestId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  nightlyPrice: number;
  guests: number;
  guestName: string;
  phone: string;
};

export type BookingStatus = "pending" | "confirmed" | "cancelled";

export type BookingError = { status: "error"; message: string };
export type BookingState = { status: "idle" } | BookingError;

export type BookingLookup = { reference: string } & (
  | { status: "cancelled" }
  | {
      status: "confirmed";
      roomName: string;
      checkIn: string;
      checkOut: string;
      guests: number;
    }
);

export type BookingLookupState =
  BookingState | { status: "found"; bookings: BookingLookup[] };
