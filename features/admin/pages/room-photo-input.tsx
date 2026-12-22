"use client";

import { useId } from "react";
import { maxRoomPhotoUploadBytes } from "@/features/rooms/rooms.types";

export function RoomPhotoInput() {
  const note = useId();
  return (
    <label className="field">
      เพิ่มรูปห้องพัก
      <input
        type="file"
        name="roomPhoto"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby={note}
        multiple
        onChange={({ currentTarget }) => {
          const size = Array.from(currentTarget.files ?? []).reduce(
            (total, file) => total + file.size,
            0,
          );
          currentTarget.setCustomValidity(
            size > maxRoomPhotoUploadBytes
              ? "กรุณาแบ่งอัปโหลดให้ไฟล์รวมไม่เกิน 4 MB ต่อครั้ง"
              : "",
          );
          if (size > maxRoomPhotoUploadBytes) currentTarget.reportValidity();
        }}
      />
      <span id={note}>เลือก JPG, PNG หรือ WebP ได้หลายรูป รวมไม่เกิน 4 MB ต่อครั้ง</span>
    </label>
  );
}
