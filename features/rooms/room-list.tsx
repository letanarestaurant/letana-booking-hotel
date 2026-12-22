"use client";

import Image from "next/image";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { DatePicker } from "@/components/date-picker";
import {
  formatBaht,
  maxPhoneDigits,
  maxStayNights,
  minPhoneDigits,
  stayNights,
} from "@/features/booking/booking-format";
import { submitBooking } from "@/features/booking/booking.actions";
import type { BookingState } from "@/features/booking/booking.types";
import { addCalendarDays } from "@/lib/calendar-dates";
import { type Room, roomPhotoUrls } from "./rooms.types";

type Props = {
  rooms: Room[];
  requestId: string;
  today: string;
  lastCheckIn?: string;
};
const initialState: BookingState = { status: "idle" };

export function RoomList({ rooms, requestId, today, lastCheckIn }: Props) {
  const [state, action, pending] = useActionState(submitBooking, initialState);
  const roomOptionId = useId();
  const [roomId, setRoomId] = useState(rooms[0].id);
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addCalendarDays(today, 1));
  const [guests, setGuests] = useState(1);
  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [gallery, setGallery] = useState<{
    roomId: string;
    index: number;
  } | null>(null);
  const galleryDialog = useRef<HTMLDialogElement>(null);
  const galleryRoom = rooms.find((item) => item.id === gallery?.roomId);
  const galleryPhotos = galleryRoom ? roomPhotoUrls(galleryRoom) : [];
  const galleryOpen = gallery !== null;
  const feedback = useRef<HTMLDivElement>(null);
  const room = rooms.find((item) => item.id === roomId) ?? rooms[0];
  const nights = stayNights(checkIn, checkOut);
  const validStay = nights >= 1 && nights <= maxStayNights;

  useEffect(() => {
    if (state.status !== "idle") feedback.current?.focus();
  }, [state]);
  useEffect(() => {
    const dialog = galleryDialog.current;
    if (galleryOpen && dialog && !dialog.open) dialog.showModal();
  }, [galleryOpen]);

  return (
    <form className="booking-grid" action={action} aria-busy={pending}>
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="nightlyPrice" value={room.price} />
      <div className="booking-fields">
        <fieldset className="panel field-panel" disabled={pending}>
          <legend>เลือกประเภทห้อง</legend>
          <div className="room-options">
            {rooms.map((option) => {
              const photos = roomPhotoUrls(option);
              const uploaded = Boolean(option.photoVersions?.length);
              const inputId = `${roomOptionId}-${option.id}`;
              return (
                <div className="room-option-card" key={option.id}>
                  {photos[0] && (
                    <div className="room-option-media">
                      <label className="room-photo-frame" htmlFor={inputId}>
                        <Image
                          className="room-photo"
                          src={photos[0]}
                          alt=""
                          width={640}
                          height={400}
                          sizes="(max-width: 31rem) 90vw, (max-width: 62rem) 45vw, 25vw"
                          unoptimized={uploaded}
                        />
                        {!uploaded && (
                          <span className="room-photo-note">ภาพตัวอย่าง</span>
                        )}
                      </label>
                      {photos.length > 1 && (
                        <button
                          className="room-photo-button"
                          type="button"
                          aria-haspopup="dialog"
                          aria-label={`ดูรูป ${option.name} ทั้ง ${photos.length} รูป`}
                          onClick={() =>
                            setGallery({ roomId: option.id, index: 0 })
                          }
                        >
                          ดูรูป ({photos.length})
                        </button>
                      )}
                    </div>
                  )}
                  <label className="room-option">
                    <span className="room-option-heading">
                      <strong className="room-name" id={`${inputId}-name`}>
                        {option.name}
                      </strong>
                      <input
                        id={inputId}
                        aria-labelledby={`${inputId}-name`}
                        type="radio"
                        name="roomId"
                        value={option.id}
                        checked={roomId === option.id}
                        onChange={() => {
                          setRoomId(option.id);
                          setGuests((count) =>
                            Math.min(count, option.maxGuests),
                          );
                        }}
                      />
                    </span>
                    <span className="room-details">
                      {option.description && `${option.description} · `}สูงสุด{" "}
                      {option.maxGuests} ท่าน
                    </span>
                    <span className="room-price">
                      {formatBaht(option.price)} <small>/ คืน</small>
                    </span>
                  </label>
                </div>
              );
            })}
          </div>
          <dialog
            ref={galleryDialog}
            className="room-gallery panel"
            aria-label={galleryRoom ? `รูปห้อง ${galleryRoom.name}` : "รูปห้องพัก"}
            onClose={() => setGallery(null)}
          >
            {gallery && galleryRoom && galleryPhotos[gallery.index] && (
              <>
                <div className="room-gallery-bar">
                  <h2>{galleryRoom.name}</h2>
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    onClick={() => galleryDialog.current?.close()}
                  >
                    ปิด
                  </button>
                </div>
                <Image
                  className="room-gallery-photo"
                  src={galleryPhotos[gallery.index]}
                  alt={`รูป ${galleryRoom.name} ที่ ${gallery.index + 1}`}
                  width={1000}
                  height={625}
                  unoptimized
                />
                <div className="room-gallery-bar">
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    disabled={gallery.index === 0}
                    onClick={() =>
                      setGallery({ ...gallery, index: gallery.index - 1 })
                    }
                  >
                    รูปก่อนหน้า
                  </button>
                  <span aria-live="polite">
                    {gallery.index + 1} / {galleryPhotos.length}
                  </span>
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    disabled={gallery.index === galleryPhotos.length - 1}
                    onClick={() =>
                      setGallery({ ...gallery, index: gallery.index + 1 })
                    }
                  >
                    รูปถัดไป
                  </button>
                </div>
              </>
            )}
          </dialog>
        </fieldset>

        <fieldset className="panel field-panel" disabled={pending}>
          <legend>รายละเอียดการเข้าพัก</legend>
          <div className="field-grid dates-grid">
            <DatePicker
              label="เช็กอิน"
              name="checkIn"
              value={checkIn}
              min={today}
              max={lastCheckIn}
              onChange={(date) => {
                setCheckIn(date);
                if (
                  checkOut <= date ||
                  stayNights(date, checkOut) > maxStayNights
                ) {
                  setCheckOut(addCalendarDays(date, 1));
                }
              }}
            />
            <DatePicker
              label="เช็กเอาต์"
              name="checkOut"
              value={checkOut}
              min={addCalendarDays(checkIn, 1)}
              max={addCalendarDays(checkIn, maxStayNights)}
              onChange={setCheckOut}
            />
            <label className="field">
              ผู้เข้าพัก
              <span className="guest-select">
                <select
                  name="guests"
                  value={guests}
                  onChange={(event) => setGuests(Number(event.target.value))}
                >
                  {Array.from(
                    { length: room.maxGuests },
                    (_, index) => index + 1,
                  ).map((count) => (
                    <option key={count} value={count}>
                      {count} ท่าน
                    </option>
                  ))}
                </select>
              </span>
            </label>
          </div>
        </fieldset>

        <fieldset className="panel field-panel" disabled={pending}>
          <legend>ข้อมูลผู้จอง</legend>
          <div className="field-grid">
            <label className="field">
              ชื่อและนามสกุล
              <input
                name="guestName"
                autoComplete="name"
                value={guestName}
                required
                minLength={2}
                maxLength={100}
                onChange={(event) => setGuestName(event.target.value)}
                placeholder="ชื่อผู้ติดต่อ"
              />
            </label>
            <label className="field">
              เบอร์โทรศัพท์
              <input
                type="tel"
                name="phone"
                inputMode="numeric"
                autoComplete="tel-national"
                value={phone}
                required
                maxLength={maxPhoneDigits}
                pattern={`[0-9]{${minPhoneDigits},${maxPhoneDigits}}`}
                onChange={(event) =>
                  setPhone(
                    event.target.value
                      .replace(/[^0-9]/g, "")
                      .slice(0, maxPhoneDigits),
                  )
                }
                onPaste={(event) => {
                  event.preventDefault();
                  const start =
                    event.currentTarget.selectionStart ?? phone.length;
                  const end = event.currentTarget.selectionEnd ?? start;
                  const available = maxPhoneDigits - phone.length + end - start;
                  const digits = event.clipboardData
                    .getData("text")
                    .replace(/[^0-9]/g, "")
                    .slice(0, available);
                  setPhone(phone.slice(0, start) + digits + phone.slice(end));
                }}
                placeholder="0812345678"
              />
            </label>
          </div>
        </fieldset>
      </div>

      <aside className="panel booking-summary" aria-labelledby="summary-title">
        <h3 id="summary-title">สรุปการจอง</h3>
        <p className="summary-room">{room.name}</p>
        <dl className="summary-rows">
          <div>
            <dt>ราคาห้องต่อคืน</dt>
            <dd>{formatBaht(room.price)}</dd>
          </div>
          <div>
            <dt>จำนวนคืน</dt>
            <dd>{validStay ? `${nights} คืน` : "—"}</dd>
          </div>
          <div>
            <dt>ผู้เข้าพัก</dt>
            <dd>{guests} ท่าน</dd>
          </div>
        </dl>
        <div className="summary-total">
          <span>ยอดรวม</span>
          <strong>{validStay ? formatBaht(room.price * nights) : "—"}</strong>
        </div>
        {state.status === "error" && (
          <div className="form-alert" role="alert" tabIndex={-1} ref={feedback}>
            {state.message}
          </div>
        )}
        <button
          className="button button-primary button-block"
          type="submit"
          disabled={pending || !validStay}
        >
          {pending ? "กำลังส่งการจอง…" : "ส่งคำขอจอง"}{" "}
          <span aria-hidden="true">→</span>
        </button>
      </aside>
    </form>
  );
}
