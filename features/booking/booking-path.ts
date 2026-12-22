export function isBookingReference(value: string) {
  return /^LT-[A-F0-9]{12}$/.test(value);
}

export function isBookingRequestId(value: string) {
  return /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}

export function bookingPaymentPath(requestId: string) {
  return `/booking/${requestId}`;
}
