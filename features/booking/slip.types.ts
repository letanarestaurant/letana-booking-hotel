const slipMessages = {
  unreadable: "อ่านสลิปไม่ได้ กรุณาใช้รูปที่มองเห็น QR บนสลิปชัดเจน",
  amount: "ยอดโอนในสลิปไม่ตรงกับยอดของรายการจอง",
  receiver: "ตรวจสอบบัญชีผู้รับเงินของโรงแรมจากสลิปนี้ไม่ได้",
  duplicate: "สลิปนี้เคยถูกตรวจสอบแล้ว กรุณาติดต่อโรงแรมพร้อมข้อมูลผู้จอง",
  unavailable: "ระบบตรวจสลิปไม่พร้อมใช้งาน กรุณาลองอีกครั้งหรือติดต่อโรงแรม",
  invalidImage: "กรุณาแนบรูปสลิป JPG, PNG, GIF หรือ WebP ขนาดไม่เกิน 4 MB",
  missing: "ไม่พบรายการจองสำหรับตรวจสลิป กรุณาติดต่อโรงแรมพร้อมข้อมูลผู้จอง",
  waiting: "เพิ่งส่งสลิปไป กรุณารอสักครู่แล้วลองอีกครั้ง",
  transferTime: "เวลาที่โอนในสลิปไม่ตรงกับช่วงการจอง กรุณาติดต่อโรงแรมพร้อมข้อมูลผู้จอง",
};

export type SlipProblem = keyof typeof slipMessages;

export function slipProblemMessage(value: string | string[] | undefined) {
  if (typeof value === "string" && Object.hasOwn(slipMessages, value)) {
    return slipMessages[value as SlipProblem];
  }
}

export type VerifiedTransfer = {
  senderBank: string;
  reference: string;
  time: Date;
};
