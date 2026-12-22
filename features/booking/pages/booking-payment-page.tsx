import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import {
  bookingPaymentMinutes,
  formatBaht,
  formatPaymentDeadline,
  formatStayDate,
} from "@/features/booking/booking-format";
import {
  bookingPaymentPath,
  isBookingRequestId,
} from "@/features/booking/booking-path";
import { findBookingForPayment } from "@/features/booking/bookings.store";
import { submitBookingSlip } from "@/features/booking/slip.actions";
import { slipProblemMessage } from "@/features/booking/slip.types";
import { isEasySlipConfigured } from "@/lib/api/easyslip-client";
import { PaymentDeadline } from "./payment-deadline";

export default async function BookingPaymentPage({
  params,
  searchParams,
}: PageProps<"/booking/[requestId]">) {
  await connection();
  const { requestId } = await params;
  if (!isBookingRequestId(requestId)) notFound();

  const booking = await findBookingForPayment(requestId);
  if (!booking) notFound();

  const { status, reference, paymentDueAt, paymentExpired, paymentExpiresAt } =
    booking;
  const autoVerification = isEasySlipConfigured();
  const now = Date.now();
  const paymentOpen = !paymentDueAt || paymentDueAt.getTime() > now;
  const refreshAt = paymentOpen ? paymentDueAt : paymentExpiresAt;
  const message = slipProblemMessage((await searchParams).slip);
  const title =
    status === "confirmed"
      ? "ยืนยันการจองแล้ว"
      : status === "cancelled"
        ? "รายการจองถูกยกเลิก"
        : "ชำระเงินและตรวจสลิป";

  return (
    <main className="shell booking-section">
      <div className="section-heading">
        <span className="heading-rule" aria-hidden="true" />
        <h1>{title}</h1>
      </div>
      <div className="confirmation-grid">
        <section
          className="panel payment-panel"
          aria-labelledby="payment-title"
        >
          <h2 id="payment-title">
            {status === "pending"
              ? "รอตรวจสอบการชำระเงิน"
              : status === "confirmed"
                ? "ชำระเงินแล้ว"
                : paymentExpired
                  ? "ยกเลิกอัตโนมัติเนื่องจากหมดเวลาชำระเงิน"
                  : "ยกเลิกแล้ว"}
          </h2>
          {status === "confirmed" && reference ? (
            <>
              <div className="reference-box">
                <span>เลข Booking ของคุณ</span>
                <strong>{reference}</strong>
              </div>
              <p>
                คัดลอกเลข Booking นี้เก็บไว้สำหรับเช็กอิน หากหาเลขไม่เจอ
                ให้แจ้งชื่อผู้จองกับพนักงาน หรือติดต่อ LINE OA ของโรงแรม
              </p>
              <Link className="header-link" href="/booking/lookup">
                ค้นหาการจองด้วยเลข Booking
              </Link>
            </>
          ) : status === "cancelled" ? (
            <p>
              {paymentExpired && "ห้องพักถูกคืนให้จองใหม่แล้ว "}
              กรุณาติดต่อโรงแรมหากโอนเงินสำหรับรายการนี้แล้ว
            </p>
          ) : (
            <>
              <p className="payment-total">{formatBaht(booking.total)}</p>
              {refreshAt && (
                <PaymentDeadline
                  refreshInMs={Math.max(0, refreshAt.getTime() - now)}
                />
              )}
              {paymentDueAt && paymentOpen && (
                <p className="notice">
                  โอนเงินและส่งสลิปภายใน {bookingPaymentMinutes} นาทีหลังจอง ก่อนเวลา{" "}
                  <time dateTime={paymentDueAt.toISOString()}>
                    {formatPaymentDeadline(paymentDueAt)}
                  </time>{" "}
                  น. (เวลาไทย)
                </p>
              )}
              {paymentOpen &&
                (booking.hasQr ? (
                  <>
                    <Image
                      className="qr-image"
                      src="/api/payment-qr"
                      alt="QR Code สำหรับโอนชำระเงินให้โรงแรม"
                      width={224}
                      height={224}
                      unoptimized
                    />
                    <p>สแกน QR เพื่อโอนตามยอด แล้วแนบสลิปด้านล่าง</p>
                  </>
                ) : (
                  <p>ติดต่อโรงแรมพร้อมชื่อผู้จองและวันเข้าพักเพื่อขอข้อมูลการชำระเงิน</p>
                ))}
              {booking.hasManualSlip && (
                <div className="notice" role="status">
                  ส่งสลิปแล้ว รอโรงแรมตรวจสอบ
                </div>
              )}
              {!paymentOpen && !booking.hasManualSlip && (
                <p className="notice" role="status">
                  กำลังตรวจสอบสลิปที่ส่งก่อนหมดเวลาชำระเงิน
                </p>
              )}
              {paymentOpen && (
                <form
                  className="slip-form"
                  action={submitBookingSlip.bind(null, requestId)}
                >
                  <label className="field">
                    แนบสลิปโอนเงิน
                    <input
                      type="file"
                      name="slip"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      required
                      aria-describedby="slip-note"
                    />
                  </label>
                  <p id="slip-note">
                    {autoVerification
                      ? "ส่งให้ EasySlip ตรวจสอบ"
                      : "ส่งให้โรงแรมตรวจสอบ"}{" "}
                    รองรับ JPG, PNG, GIF และ WebP ไม่เกิน 4 MB
                  </p>
                  {message && (
                    <div className="form-alert" role="alert">
                      {message}
                    </div>
                  )}
                  <button className="button button-primary" type="submit">
                    ส่งตรวจสลิป
                  </button>
                </form>
              )}
              <form
                className="payment-refresh"
                action={bookingPaymentPath(requestId)}
              >
                <p>เก็บลิงก์หน้านี้ไว้เพื่อกลับมาตรวจสถานะและดูเลข Booking หลังยืนยันยอด</p>
                <button
                  className="button button-secondary button-small"
                  type="submit"
                >
                  อัปเดตสถานะ
                </button>
              </form>
            </>
          )}
        </section>
        <aside
          className="panel confirmation-panel"
          aria-labelledby="stay-title"
        >
          <h2 id="stay-title">รายละเอียดการเข้าพัก</h2>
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
            {status === "confirmed" && (
              <div>
                <dt>ยอดชำระ</dt>
                <dd>{formatBaht(booking.total)}</dd>
              </div>
            )}
          </dl>
          {status !== "pending" && (
            <Link className="button button-secondary" href="/#booking">
              จองห้องพักอีกครั้ง
            </Link>
          )}
        </aside>
      </div>
    </main>
  );
}
