import { randomUUID } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import {
  changeBookingStatus,
  loginAdmin,
  logoutAdmin,
  saveSettings,
  updateCoverPhoto,
  updateRoomType,
} from "@/features/admin/admin.actions";
import {
  isAdminConfigured,
  isAdminSignedIn,
} from "@/features/admin/services/admin-auth";
import {
  formatBaht,
  formatPaymentDeadline,
  formatStayDate,
  maxAdvanceBookingMonths,
} from "@/features/booking/booking-format";
import {
  getBookingSettings,
  listRecentBookings,
} from "@/features/booking/bookings.store";
import { listStoredRoomTypes } from "@/features/rooms/rooms.store";
import { roomPhotoUrl, roomPhotoUrls } from "@/features/rooms/rooms.types";
import { getRooms } from "@/features/rooms/services/rooms.service";
import { isEasySlipConfigured } from "@/lib/api/easyslip-client";
import styles from "./admin.module.css";
import { RoomPhotoInput } from "./room-photo-input";

const bookingStatuses = {
  pending: "รอตรวจสอบการชำระเงิน",
  confirmed: "ยืนยันแล้ว",
};

const roomMessages: Record<string, string> = {
  created: "เพิ่มประเภทห้องแล้ว",
  saved: "บันทึกข้อมูลห้องพักแล้ว",
  invalid: "กรุณาตรวจสอบชื่อห้อง ราคา จำนวนผู้เข้าพัก และจำนวนห้อง",
  unavailable: "ไม่พบประเภทห้องนี้ กรุณาโหลดหน้าใหม่",
  "invalid-image": "กรุณาเลือกรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 4 MB",
  "photos-too-large": "กรุณาแบ่งอัปโหลดให้ไฟล์รวมไม่เกิน 4 MB ต่อครั้ง",
};

const sections = [
  ["reservations", "รายการจอง"],
  ["room-types", "ประเภทห้องพัก"],
  ["booking-settings", "ตั้งค่าการจอง"],
  ["appearance", "รูปหน้าปก"],
];

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const params = await searchParams;
  if (!(await isAdminSignedIn())) {
    return (
      <main className={styles.login}>
        <section className={styles.loginPanel} aria-labelledby="login-title">
          <Link
            className={styles.lightBrand}
            href="/"
            aria-label="Letana Hotel หน้าแรก"
          >
            LETANA <span>HOTEL</span>
          </Link>
          <div className={styles.loginContent}>
            <h1 id="login-title">เข้าสู่ระบบพนักงาน</h1>
            {isAdminConfigured() ? (
              <form className={styles.form} action={loginAdmin}>
                <label className="field">
                  รหัสผ่านพนักงาน
                  <input
                    type="password"
                    name="password"
                    required
                    autoComplete="current-password"
                    maxLength={512}
                  />
                </label>
                {params.login === "error" && (
                  <p className="form-alert" role="alert">
                    เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบรหัสผ่านหรือลองใหม่ภายหลัง
                  </p>
                )}
                <button className="button button-primary" type="submit">
                  เข้าสู่ระบบ
                </button>
              </form>
            ) : (
              <p className={styles.muted}>
                ตั้งค่า <code>ADMIN_PASSWORD</code> ก่อนใช้งานหลังบ้าน
              </p>
            )}
          </div>
          <Link className={styles.backLink} href="/">
            ← หน้าจองห้องพัก
          </Link>
        </section>
        <div className={styles.loginVisual}>
          <Image
            src="/hotel-hero.webp"
            fill
            preload
            sizes="(min-width: 48rem) 56vw, 100vw"
            alt=""
          />
        </div>
      </main>
    );
  }

  const [settings, bookings, rooms] = await Promise.all([
    getBookingSettings(),
    listRecentBookings(),
    getRooms().catch(listStoredRoomTypes),
  ]);
  const coverVersion = settings.heroImageVersion;
  const roomMessage =
    typeof params.room === "string" && Object.hasOwn(roomMessages, params.room)
      ? roomMessages[params.room]
      : null;
  const roomSaved = params.room === "created" || params.room === "saved";
  const pendingBookings = bookings.filter(
    (booking) => booking.status === "pending",
  ).length;
  const activeRooms = rooms.filter((room) => room.inventory > 0).length;

  return (
    <div className={styles.dashboard}>
      <aside className={styles.sidebar}>
        <Link
          className={styles.brand}
          href="/admin"
          aria-label="Letana Hotel หลังบ้าน"
        >
          LETANA <span>HOTEL</span>
        </Link>
        <nav className={styles.navigation} aria-label="เมนูพนักงาน">
          {sections.map(([id, name]) => (
            <a key={id} href={`#${id}`}>
              {name}
            </a>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <Link href="/">
            หน้าจองห้องพัก <span aria-hidden="true">↗</span>
          </Link>
          <form action={logoutAdmin}>
            <button type="submit">ออกจากระบบ</button>
          </form>
        </div>
      </aside>

      <main className={styles.workspace}>
        <header className={styles.pageHeading}>
          <h1>จัดการการจอง</h1>
          <p className={styles.status} data-open={settings.isOpen}>
            {settings.isOpen ? "เปิดรับจอง" : "ปิดรับจอง"}
          </p>
        </header>

        <dl className={styles.metrics}>
          <div>
            <dt>รายการจองล่าสุด</dt>
            <dd>{bookings.length}</dd>
          </div>
          <div>
            <dt>รอตรวจสอบยอดโอน</dt>
            <dd>{pendingBookings}</dd>
          </div>
          <div>
            <dt>ประเภทห้องที่เปิดใช้งาน</dt>
            <dd>
              {activeRooms}
              <span> / {rooms.length}</span>
            </dd>
          </div>
        </dl>

        <section
          className={styles.panel}
          id="reservations"
          aria-labelledby="reservations-title"
        >
          <div className={styles.sectionHeading}>
            <h2 id="reservations-title">รายการจองล่าสุด</h2>
            {bookings.length > 0 && (
              <span className={styles.muted}>
                ล่าสุด {bookings.length} รายการ
              </span>
            )}
          </div>
          {params.booking === "saved" && (
            <p className="notice" role="status">
              อัปเดตสถานะการจองแล้ว
            </p>
          )}
          {params.booking === "unavailable" && (
            <p className="form-alert" role="alert">
              อัปเดตสถานะไม่ได้ กรุณาตรวจสอบสถานะปัจจุบันของรายการ
            </p>
          )}
          {bookings.length === 0 ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon} aria-hidden="true" />
              <p>ไม่มีรายการจองในขณะนี้</p>
            </div>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">เลขจอง</th>
                    <th scope="col">ชื่อผู้จอง</th>
                    <th scope="col">เบอร์โทรศัพท์</th>
                    <th scope="col">ห้องพัก / วันเข้าพัก</th>
                    <th scope="col">ยอดรวม</th>
                    <th className={styles.statusColumn} scope="col">
                      สถานะ
                    </th>
                    <th scope="col">จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((booking) => (
                    <tr key={booking.reference}>
                      <td>
                        <strong className={styles.bookingCode}>
                          {booking.reference}
                        </strong>
                      </td>
                      <td>{booking.guestName}</td>
                      <td className={styles.phoneNumber}>
                        <a href={`tel:${booking.phone}`}>{booking.phone}</a>
                      </td>
                      <td>
                        {booking.roomName} · {booking.guests} ท่าน
                        <br />
                        <span className={styles.stayDates}>
                          {formatStayDate(booking.checkIn)} –{" "}
                          {formatStayDate(booking.checkOut)}
                        </span>
                      </td>
                      <td className={styles.total}>
                        {formatBaht(booking.total)}
                      </td>
                      <td className={styles.statusColumn}>
                        <span
                          className={styles.bookingStatus}
                          data-status={booking.status}
                        >
                          {bookingStatuses[booking.status]}
                        </span>
                        {booking.verifiedByEasySlip && (
                          <p className={styles.hint}>ตรวจสลิปผ่าน EasySlip</p>
                        )}
                        {booking.status === "pending" &&
                          booking.hasManualSlip &&
                          booking.paymentDueAt && (
                            <p className={styles.hint}>
                              ตรวจเวลาที่โอนก่อน{" "}
                              {formatPaymentDeadline(booking.paymentDueAt)} น.
                            </p>
                          )}
                      </td>
                      <td>
                        <form
                          className={styles.rowActions}
                          action={changeBookingStatus}
                        >
                          <input
                            type="hidden"
                            name="reference"
                            value={booking.reference}
                          />
                          {booking.hasManualSlip && (
                            <Link
                              className="button button-secondary button-small"
                              href={`/admin/bookings/${booking.reference}/slip`}
                              prefetch={false}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              ดูสลิป
                            </Link>
                          )}
                          {booking.status === "pending" && (
                            <button
                              className="button button-secondary button-small"
                              type="submit"
                              name="status"
                              value="confirmed"
                            >
                              ยืนยันยอดโอน
                            </button>
                          )}
                          <button
                            className="button button-secondary button-small"
                            type="submit"
                            name="status"
                            value="cancelled"
                          >
                            ยกเลิก
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section
          className={styles.roomsSection}
          id="room-types"
          aria-labelledby="room-types-title"
        >
          <div className={styles.sectionHeading}>
            <h2 id="room-types-title">ประเภทห้องพัก</h2>
            <Link
              href="/admin?edit=create#room-create"
              className="button button-primary"
            >
              <span aria-hidden="true">+</span> เพิ่มประเภทห้อง
            </Link>
          </div>
          {roomMessage && params.room === "unavailable" && (
            <p className="form-alert" role="alert">
              {roomMessage}
            </p>
          )}
          <div className={styles.roomGrid}>
            {[...rooms, null].map((room) => {
              const editor = room ? `edit-${room.id}` : "create";
              const open = params.edit === editor;
              const photo = room && roomPhotoUrls(room)[0];
              const photoVersions = room?.photoVersions ?? [];
              return (
                <details
                  className={styles.roomCard}
                  data-new={!room}
                  id={`room-${editor}`}
                  key={editor}
                  open={open}
                >
                  <summary>
                    {room ? (
                      <>
                        <span className={styles.roomVisual}>
                          {photo ? (
                            <Image
                              src={photo}
                              alt=""
                              fill
                              sizes="(max-width: 37rem) 92vw, (max-width: 65rem) 44vw, 25vw"
                              unoptimized={photoVersions.length > 0}
                            />
                          ) : (
                            <span className={styles.noPhoto}>ยังไม่มีรูปห้องพัก</span>
                          )}
                          {photo && photoVersions.length === 0 && (
                            <span className={styles.sampleLabel}>
                              ภาพตัวอย่าง
                            </span>
                          )}
                        </span>
                        <span className={styles.roomInfo}>
                          <strong className={styles.roomName}>
                            {room.name}
                          </strong>
                          <span className={styles.roomPrice}>
                            {formatBaht(room.price)} <small>/ คืน</small>
                          </span>
                          <span className={styles.roomMeta}>
                            {room.inventory > 0
                              ? `${room.inventory} ห้อง`
                              : "ปิดรับจอง"}{" "}
                            · สูงสุด {room.maxGuests} ท่าน
                          </span>
                          <span className={styles.editLabel}>
                            แก้ไขห้องพัก <span aria-hidden="true">⌄</span>
                          </span>
                        </span>
                      </>
                    ) : (
                      <strong className={styles.newRoom}>
                        เพิ่มประเภทห้อง <span aria-hidden="true">+</span>
                      </strong>
                    )}
                  </summary>
                  <form
                    className={`${styles.form} ${styles.roomForm}`}
                    action={updateRoomType}
                  >
                    {room ? (
                      <input type="hidden" name="id" value={room.id} />
                    ) : (
                      <input
                        type="hidden"
                        name="draftId"
                        value={randomUUID()}
                      />
                    )}
                    <label className="field">
                      ชื่อประเภทห้อง
                      <input
                        name="name"
                        defaultValue={room?.name}
                        required
                        maxLength={100}
                      />
                    </label>
                    <label className="field">
                      รายละเอียดห้อง (ไม่บังคับ)
                      <textarea
                        name="description"
                        defaultValue={room?.description}
                        rows={2}
                        maxLength={500}
                      />
                    </label>
                    <div className={styles.roomFields}>
                      <label className="field">
                        ราคาต่อคืน (บาท)
                        <input
                          type="number"
                          name="price"
                          required
                          min={1}
                          max={1000000}
                          step={1}
                          defaultValue={room?.price}
                        />
                      </label>
                      <label className="field">
                        จำนวนผู้เข้าพักสูงสุด
                        <input
                          type="number"
                          name="maxGuests"
                          required
                          min={1}
                          max={30}
                          step={1}
                          defaultValue={room?.maxGuests ?? 2}
                        />
                      </label>
                      <label className="field">
                        จำนวนห้องทั้งหมด
                        <input
                          type="number"
                          name="inventory"
                          required
                          min={0}
                          max={2147483647}
                          step={1}
                          defaultValue={room?.inventory ?? 1}
                        />
                      </label>
                    </div>
                    <RoomPhotoInput />
                    {photoVersions.length > 0 ? (
                      <div className={styles.roomPhotos}>
                        {photoVersions.map((version, index) => (
                          <label
                            className={styles.roomPhotoChoice}
                            key={version}
                          >
                            <Image
                              src={roomPhotoUrl(version)}
                              alt={`รูปห้องพักที่ ${index + 1}`}
                              width={120}
                              height={75}
                              unoptimized
                            />
                            <span className={styles.checkRow}>
                              <input
                                type="checkbox"
                                name="removeRoomPhoto"
                                value={version}
                              />
                              {photoVersions.length === 1
                                ? "ลบรูปห้องพัก"
                                : `ลบรูปที่ ${index + 1}`}
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      photo && (
                        <label className={styles.checkRow}>
                          <input type="checkbox" name="hideRoomSample" />
                          ซ่อนภาพตัวอย่าง
                        </label>
                      )
                    )}
                    {open && roomMessage && (
                      <p
                        className={roomSaved ? "notice" : "form-alert"}
                        role={roomSaved ? "status" : "alert"}
                      >
                        {roomMessage}
                      </p>
                    )}
                    <button className="button button-primary" type="submit">
                      {room ? "บันทึกข้อมูลห้อง" : "เพิ่มประเภทห้อง"}
                    </button>
                  </form>
                </details>
              );
            })}
          </div>
        </section>

        <div className={styles.settingsGrid}>
          <section
            className={styles.panel}
            id="booking-settings"
            aria-labelledby="settings-title"
          >
            <div className={styles.sectionHeading}>
              <h2 id="settings-title">ตั้งค่าการจอง</h2>
            </div>
            <form className={styles.form} action={saveSettings}>
              <label className={styles.switchRow}>
                <input
                  className={styles.switch}
                  type="checkbox"
                  name="isOpen"
                  defaultChecked={settings.isOpen}
                />
                <span>เปิดรับจองห้องพัก</span>
              </label>
              <div>
                <label className="field">
                  จองล่วงหน้าได้ (เดือน)
                  <input
                    type="number"
                    name="advanceBookingMonths"
                    min={0}
                    max={maxAdvanceBookingMonths}
                    step={1}
                    placeholder="ไม่จำกัด"
                    defaultValue={settings.advanceBookingMonths ?? ""}
                    aria-describedby="advance-booking-note"
                  />
                </label>
                <p className={styles.hint} id="advance-booking-note">
                  ใช้กับวันเช็กอิน ใส่ 0 เพื่อรับจองเฉพาะวันนี้ หรือเว้นว่างเพื่อไม่จำกัด
                </p>
              </div>
              <div className={styles.qrSettings}>
                <div>
                  <label className="field">
                    QR Code สำหรับรับโอน
                    <input
                      type="file"
                      name="paymentQr"
                      accept="image/png,image/jpeg"
                      aria-describedby="qr-file-note"
                    />
                  </label>
                  <p className={styles.hint} id="qr-file-note">
                    ใช้รูป PNG หรือ JPEG ขนาดไม่เกิน 1 MB
                  </p>
                  <p className={styles.hint}>
                    {isEasySlipConfigured()
                      ? "ตั้งค่าโทเคน EasySlip แล้ว"
                      : "ยังไม่ได้ตั้งค่าโทเคน EasySlip"}
                  </p>
                  {settings.hasQr && (
                    <label className={styles.checkRow}>
                      <input type="checkbox" name="removeQr" /> ลบ QR Code ปัจจุบัน
                    </label>
                  )}
                </div>
                {settings.hasQr && (
                  <Image
                    className={styles.qr}
                    src={`/api/payment-qr?preview=${randomUUID()}`}
                    alt="QR Code ที่ใช้อยู่"
                    width={160}
                    height={160}
                    unoptimized
                  />
                )}
              </div>
              {params.settings === "saved" && (
                <p className="notice" role="status">
                  บันทึกการตั้งค่าแล้ว
                </p>
              )}
              {params.settings === "invalid-image" && (
                <p className="form-alert" role="alert">
                  กรุณาเลือกไฟล์ PNG หรือ JPEG ขนาดไม่เกิน 1 MB
                  และเลือกอัปโหลดหรือลบอย่างใดอย่างหนึ่ง
                </p>
              )}
              {params.settings === "invalid-months" && (
                <p className="form-alert" role="alert">
                  กรุณากรอกจำนวนเดือนเป็นจำนวนเต็มตั้งแต่ 0 หรือเว้นว่างเพื่อไม่จำกัด
                </p>
              )}
              <button className="button button-primary" type="submit">
                บันทึกการตั้งค่า
              </button>
            </form>
          </section>

          <section
            className={styles.panel}
            id="appearance"
            aria-labelledby="appearance-title"
          >
            <div className={styles.sectionHeading}>
              <h2 id="appearance-title">รูปหน้าปก</h2>
            </div>
            <form className={styles.form} action={updateCoverPhoto}>
              <Image
                className={styles.cover}
                src={
                  coverVersion
                    ? `/api/hotel-images/${coverVersion}`
                    : "/hotel-hero.webp"
                }
                alt="รูปหน้าปกปัจจุบัน"
                width={640}
                height={360}
                sizes="(max-width: 48rem) 90vw, 45vw"
                unoptimized={Boolean(coverVersion)}
              />
              <div>
                <label className="field">
                  อัปโหลดรูปหน้าปก
                  <input
                    type="file"
                    name="coverPhoto"
                    accept="image/jpeg,image/png,image/webp"
                    aria-describedby="cover-note"
                  />
                </label>
                <p className={styles.hint} id="cover-note">
                  JPG, PNG หรือ WebP ขนาดไม่เกิน 4 MB
                </p>
                {coverVersion && (
                  <label className={styles.checkRow}>
                    <input type="checkbox" name="removeCover" /> ใช้รูปหน้าปกเดิม
                  </label>
                )}
              </div>
              {params.cover === "saved" && (
                <p className="notice" role="status">
                  บันทึกรูปหน้าปกแล้ว
                </p>
              )}
              {params.cover === "invalid-image" && (
                <p className="form-alert" role="alert">
                  กรุณาเลือกรูป JPG, PNG หรือ WebP ขนาดไม่เกิน 4 MB
                </p>
              )}
              {params.cover === "choose-image" && (
                <p className="form-alert" role="alert">
                  กรุณาเลือกอัปโหลดรูปใหม่หรือกลับไปใช้รูปเดิมอย่างใดอย่างหนึ่ง
                </p>
              )}
              <button className="button button-primary" type="submit">
                บันทึกรูปหน้าปก
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
