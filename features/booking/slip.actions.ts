"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { bookingPaymentPath, isBookingRequestId } from "./booking-path";
import { checkBookingSlip } from "./services/slip.service";

export async function submitBookingSlip(requestId: string, form: FormData) {
  if (!isBookingRequestId(requestId)) notFound();

  const slip = form.get("slip");
  const problem =
    slip instanceof File
      ? await checkBookingSlip(requestId, slip)
      : "invalidImage";
  const path = bookingPaymentPath(requestId);
  if (problem) redirect(`${path}?slip=${problem}`);

  revalidatePath(path);
  redirect(path);
}
