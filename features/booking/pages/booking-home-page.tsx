import { randomUUID } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import {
  hotelToday,
  lastBookableCheckIn,
} from "@/features/booking/booking-format";
import { getBookingSettings } from "@/features/booking/bookings.store";
import { RoomList } from "@/features/rooms/room-list";
import { getRooms } from "@/features/rooms/services/rooms.service";

export default async function HomePage() {
  await connection();
  const [settings, rooms] = await Promise.all([
    getBookingSettings().catch(() => null),
    getRooms().catch(() => null),
  ]);
  const coverVersion = settings?.heroImageVersion;
  const bookableRooms = rooms?.filter((room) => room.inventory > 0) ?? [];
  const today = hotelToday();

  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <Link className="wordmark" href="/" aria-label="Letana Hotel หน้าแรก">
            LETANA <span>HOTEL</span>
          </Link>
          <nav className="header-nav" aria-label="เมนูหลัก">
            <Link className="header-link" href="/booking/lookup">
              ค้นหาการจอง
            </Link>
            <a className="header-link" href="#booking">
              จองห้องพัก <span aria-hidden="true">↗</span>
            </a>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-media">
            <Image
              src={
                coverVersion
                  ? `/api/hotel-images/${coverVersion}`
                  : "/hotel-hero.webp"
              }
              alt=""
              fill
              preload
              unoptimized={Boolean(coverVersion)}
              sizes="(max-width: 42rem) 100vw, 67vw"
            />
          </div>
          <div className="shell hero-inner">
            <div className="hero-content">
              <h1 id="hero-title">
                พักที่ <em>Letana</em>
              </h1>
              <p>เลือกห้องพักและวันเข้าพัก รับเลขจองเมื่อยืนยันการชำระเงิน</p>
              <a className="button button-primary" href="#booking">
                เลือกห้องพัก <span aria-hidden="true">↓</span>
              </a>
            </div>
          </div>
        </section>

        <section
          className="shell booking-section"
          id="booking"
          aria-labelledby="booking-title"
        >
          <div className="section-heading">
            <span className="heading-rule" aria-hidden="true" />
            <h2 id="booking-title">จองห้องพัก</h2>
          </div>
          {!settings || !rooms ? (
            <p className="panel notice" role="status">
              ระบบจองห้องพักยังไม่พร้อมให้บริการ กรุณาลองใหม่ภายหลัง
            </p>
          ) : !settings.isOpen ? (
            <p className="panel notice" role="status">
              โรงแรมปิดรับจองห้องพักชั่วคราว
            </p>
          ) : bookableRooms.length === 0 ? (
            <p className="panel notice" role="status">
              ขณะนี้ไม่มีห้องพักที่เปิดให้จอง
            </p>
          ) : (
            <RoomList
              rooms={bookableRooms}
              requestId={randomUUID()}
              today={today}
              lastCheckIn={lastBookableCheckIn(
                today,
                settings.advanceBookingMonths,
              )}
            />
          )}
        </section>
      </main>

      <footer className="site-footer">
        <div className="shell footer-inner">
          <span>Letana Hotel</span>
          <Link href="/admin" prefetch={false}>
            สำหรับพนักงาน
          </Link>
        </div>
      </footer>
    </>
  );
}
