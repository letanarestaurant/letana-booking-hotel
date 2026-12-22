import { isAdminSignedIn } from "@/features/admin/services/admin-auth";
import { isBookingReference } from "@/features/booking/booking-path";
import { findManualSlip } from "@/features/booking/slips.store";

export async function GET(
  _request: Request,
  context: RouteContext<"/admin/bookings/[reference]/slip">,
) {
  const { reference } = await context.params;
  const privateHeaders = { "Cache-Control": "private, no-store" };
  if (!isBookingReference(reference) || !(await isAdminSignedIn())) {
    return new Response(null, { status: 404, headers: privateHeaders });
  }

  const image = await findManualSlip(reference);
  if (!image)
    return new Response(null, { status: 404, headers: privateHeaders });

  return new Response(Uint8Array.from(image), {
    headers: {
      ...privateHeaders,
      "Content-Type": "image/webp",
      "Content-Disposition": 'inline; filename="payment-slip.webp"',
      "X-Content-Type-Options": "nosniff",
    },
  });
}
