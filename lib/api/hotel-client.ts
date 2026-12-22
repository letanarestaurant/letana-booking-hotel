import "server-only";

export async function fetchHotelApiJson(
  baseUrl: string,
  path: string,
): Promise<unknown> {
  const url = new URL(path, `${baseUrl.replace(/\/+$/, "")}/`);
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });

  if (!response.ok) {
    throw new Error(`Hotel API returned HTTP ${response.status}`);
  }

  return response.json();
}
