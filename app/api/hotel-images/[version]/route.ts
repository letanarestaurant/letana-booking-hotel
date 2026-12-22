import { findHotelPhoto } from "@/lib/db/hotel-images";

export async function GET(
  _request: Request,
  context: RouteContext<"/api/hotel-images/[version]">,
) {
  const { version } = await context.params;
  const photo = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(version)
    ? await findHotelPhoto(version)
    : null;

  if (!photo) return new Response(null, { status: 404 });

  return new Response(Uint8Array.from(photo), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
