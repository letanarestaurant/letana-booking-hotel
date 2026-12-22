# แนวทางทำงานในโปรเจกต์ Letana Booking Hotel

- อ่าน `README.md` และตรวจโครงสร้างโปรเจกต์ก่อนแก้ไข
- แก้เฉพาะส่วนที่เกี่ยวข้องกับงานและเก็บการเปลี่ยนแปลงเดิมของผู้ใช้ไว้
- ใช้คอมโพเนนต์ที่มีอยู่แล้วในโปรเจกต์เท่านั้น ก่อนเพิ่มหรือแก้ UI ให้ค้นหาคอมโพเนนต์ที่ใช้ซ้ำได้ หากต้องเพิ่มความสามารถ ให้ปรับหรือประกอบคอมโพเนนต์เดิมเข้าด้วยกัน
- ใช้รูปแบบโค้ดและคำสั่งตรวจสอบที่โปรเจกต์มีอยู่ เมื่อเพิ่มหรือเปลี่ยนวิธีติดตั้งหรือรัน ให้ปรับ `README.md` ให้ตรงกัน
- ตรวจสอบส่วนที่แก้ด้วยวิธีที่เหมาะกับงาน แล้วสรุปสิ่งที่เปลี่ยนและผลการตรวจสอบ
- ก่อน `git push` ทุกครั้ง ให้รัน formatter ของโปรเจกต์กับไฟล์ที่เปลี่ยนในชุด commit ที่จะ push หาก formatter แก้ไขไฟล์ ให้รวมผลการจัดรูปแบบไว้ใน commit ก่อน push

## โครงสร้างโปรเจกต์และการ deploy

- ใช้ Next.js แบบ App Router วาง `page.tsx`, `layout.tsx` และ `route.ts` ใน `app/` ที่ราก repo ให้ `page.tsx` เรียกหน้าจาก `features/<feature>/pages/` และเก็บ metadata ของเส้นทางไว้กับ route หรือ Layout ที่เกี่ยวข้อง
- เลือกฟีเจอร์ตามงาน ใช้ `features/booking/` สำหรับการจอง หน้าชำระเงิน ค้นหาการจอง และสลิป ใช้ `features/rooms/` สำหรับข้อมูลประเภทห้องและรูปห้อง ใช้ `features/admin/` สำหรับหน้าจัดการและเซสชันพนักงาน
- เก็บ UI เฉพาะหน้าและสไตล์ของหน้านั้นใน `pages/` ตรวจ `components/` และคอมโพเนนต์เดิมของฟีเจอร์ก่อนแก้ UI เช่น ใช้ `components/date-picker.tsx` เมื่อเพิ่มช่องเลือกวันที่
- วาง Server Action ใน `*.actions.ts` ของฟีเจอร์เดิม ให้ action รับและตรวจข้อมูลจากฟอร์ม ตรวจสิทธิ์ของงานหลังบ้าน และเรียก service หรือ store ตามหน้าที่
- วางกติกาและลำดับงานที่แชร์ได้ใน `services/` เช่น `features/booking/services/slip.service.ts` จัดการ flow ตรวจสลิป ส่วนรายละเอียดการเรียก EasySlip อยู่ใน `lib/api/easyslip-client.ts`
- วาง SQL และ transaction ของฟีเจอร์ใน `*.store.ts` ใช้การเชื่อมต่อร่วมจาก `lib/db/database.ts` และปรับ `lib/db/schema.ts` ให้เริ่มระบบได้ทั้งกับฐานใหม่และฐานที่มีข้อมูลเดิม หากงานเปลี่ยนโครงสร้างฐานข้อมูล
- ใช้ `*.types.ts` สำหรับชนิดข้อมูลที่ใช้ร่วมในฟีเจอร์ และเก็บการเข้าถึงฐานข้อมูลหรือ token ของบริการภายนอกไว้ฝั่งเซิร์ฟเวอร์
- วางรูปและไฟล์ static ที่เผยแพร่ผ่าน URL โดยตรงไว้ใน `public/` วาง `package.json` และไฟล์ config ของ Next.js ไว้ที่ราก repo
- ใช้ Vercel เป็นแพลตฟอร์ม deploy โดยใช้ราก repo เป็น Root Directory

### จุดเริ่มเมื่อจะแก้โค้ด

| งาน                         | เปิดไฟล์แรก                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ปรับหน้าแรกหรือฟอร์มจอง         | [booking-home-page.tsx](features/booking/pages/booking-home-page.tsx) และ [room-list.tsx](features/rooms/room-list.tsx)                                      |
| ปรับการโหลดข้อมูลห้องจาก API    | [rooms.service.ts](features/rooms/services/rooms.service.ts)                                                                                                 |
| ปรับกติกาจองห้องหรือการนับห้องว่าง | [booking.actions.ts](features/booking/booking.actions.ts) และ [bookings.store.ts](features/booking/bookings.store.ts)                                        |
| ปรับหน้าชำระเงินหรือการตรวจสลิป  | [booking-payment-page.tsx](features/booking/pages/booking-payment-page.tsx) และ [slip.service.ts](features/booking/services/slip.service.ts)                 |
| ปรับการค้นหาการจอง            | [booking-lookup-page.tsx](features/booking/pages/booking-lookup-page.tsx) และ `lookupBooking()` ใน [booking.actions.ts](features/booking/booking.actions.ts) |
| ปรับหน้าหลังบ้าน                | [admin-page.tsx](features/admin/pages/admin-page.tsx) และ [admin.actions.ts](features/admin/admin.actions.ts)                                                |
