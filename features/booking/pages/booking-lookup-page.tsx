"use client";

import { useActionState, useState } from "react";
import { DatePicker } from "@/components/date-picker";
import {
  formatStayDate,
  maxPhoneDigits,
  minPhoneDigits,
} from "@/features/booking/booking-format";
import { lookupBooking } from "@/features/booking/booking.actions";
import type { BookingLookupState } from "@/features/booking/booking.types";

const initialState: BookingLookupState = { status: "idle" };

export default function BookingLookupPage() {
  const [state, action, pending] = useActionState(lookupBooking, initialState);
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState("reference");
  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [showResult, setShowResult] = useState(true);
  const bookings =
    showResult && !pending && state.status === "found" ? state.bookings : [];
  const phoneLength = method === "name" ? 4 : maxPhoneDigits;

  const nameField = (
    <label className="field">
      ชื่อและนามสกุลที่ใช้จอง
      <input
        name="guestName"
        autoComplete="name"
        minLength={2}
        maxLength={100}
        required
        value={guestName}
        onChange={(event) => setGuestName(event.target.value)}
      />
    </label>
  );
  const phoneField = (
    <label className="field">
      {method === "name" ? "เลขท้ายเบอร์โทรศัพท์ 4 หลัก" : "เบอร์โทรศัพท์ที่ใช้จอง"}
      <input
        name="phone"
        type="tel"
        inputMode="numeric"
        autoComplete={method === "name" ? "off" : "tel-national"}
        maxLength={phoneLength}
        minLength={method === "name" ? 4 : minPhoneDigits}
        required
        value={phone}
        onChange={(event) =>
          setPhone(
            event.target.value.replace(/[^0-9]/g, "").slice(0, phoneLength),
          )
        }
      />
    </label>
  );

  return (
    <main className="shell booking-section">
      <div className="section-heading">
        <span className="heading-rule" aria-hidden="true" />
        <h1>ค้นหาการจอง</h1>
      </div>
      <div className="confirmation-grid">
        <section className="panel payment-panel" aria-label="แบบฟอร์มค้นหาการจอง">
          <form
            className="payment-refresh"
            action={action}
            aria-busy={pending}
            onSubmit={() => setShowResult(true)}
            onReset={(event) => event.preventDefault()}
          >
            <input type="hidden" name="method" value={method} />
            <label className="field">
              ค้นหาด้วย
              <span className="guest-select">
                <select
                  value={method}
                  onChange={(event) => {
                    setMethod(event.target.value);
                    setPhone("");
                    setShowResult(false);
                  }}
                >
                  <option value="reference">เลข Booking</option>
                  <option value="name">ชื่อผู้จอง</option>
                  <option value="phone">เบอร์โทรศัพท์</option>
                </select>
              </span>
            </label>
            {method === "reference" ? (
              <label className="field">
                เลข Booking
                <input
                  name="reference"
                  placeholder="LT-1A2B3C4D5E6F"
                  required
                  maxLength={32}
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                />
              </label>
            ) : (
              <>
                {method === "name" ? (
                  <>
                    {nameField}
                    {phoneField}
                  </>
                ) : (
                  <>
                    {phoneField}
                    {nameField}
                  </>
                )}
                <DatePicker
                  name="checkIn"
                  label="วันเช็กอินที่ใช้จอง"
                  value={checkIn}
                  onChange={setCheckIn}
                />
              </>
            )}
            {showResult && state.status === "error" && !pending && (
              <div className="form-alert" role="alert">
                {state.message}
              </div>
            )}
            <button
              className="button button-primary"
              type="submit"
              disabled={pending}
            >
              {pending ? "กำลังค้นหา…" : "ค้นหาการจอง"}
            </button>
          </form>
        </section>
        <div className="booking-fields" aria-live="polite" aria-busy={pending}>
          {bookings.map((booking) => (
            <section
              className="panel confirmation-panel"
              aria-labelledby={`lookup-result-${booking.reference}`}
              key={booking.reference}
            >
              <h2 id={`lookup-result-${booking.reference}`}>
                {booking.status === "confirmed"
                  ? "ยืนยันการจองแล้ว"
                  : "รายการจองถูกยกเลิก"}
              </h2>
              <div className="reference-box">
                <span>เลข Booking</span>
                <strong>{booking.reference}</strong>
              </div>
              {booking.status === "confirmed" && (
                <>
                  <p className="summary-room">{booking.roomName}</p>
                  <dl className="summary-rows">
                    <div>
                      <dt>เช็กอิน</dt>
                      <dd>{formatStayDate(booking.checkIn)}</dd>
                    </div>
                    <div>
                      <dt>เช็กเอาต์</dt>
                      <dd>{formatStayDate(booking.checkOut)}</dd>
                    </div>
                    <div>
                      <dt>ผู้เข้าพัก</dt>
                      <dd>{booking.guests} ท่าน</dd>
                    </div>
                  </dl>
                </>
              )}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
