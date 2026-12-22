import { getPaymentQr } from "@/features/booking/bookings.store";

export async function GET() {
  const qr = await getPaymentQr();
  if (!qr)
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });

  return new Response(Uint8Array.from(qr), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
