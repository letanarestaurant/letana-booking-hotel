import { fetchHotelApiJson } from "@/lib/api/hotel-client";
import { roomCatalog } from "../room-catalog";
import { listStoredRoomTypes } from "../rooms.store";
import type { Room } from "../rooms.types";

function isRoom(value: unknown): value is Room {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    /^[a-z0-9-]{1,80}$/i.test(value.id) &&
    "name" in value &&
    typeof value.name === "string" &&
    value.name.trim().length > 0 &&
    "description" in value &&
    typeof value.description === "string" &&
    "price" in value &&
    typeof value.price === "number" &&
    Number.isInteger(value.price) &&
    value.price > 0 &&
    value.price <= 1000000 &&
    "maxGuests" in value &&
    typeof value.maxGuests === "number" &&
    Number.isInteger(value.maxGuests) &&
    value.maxGuests > 0 &&
    value.maxGuests <= 30 &&
    "inventory" in value &&
    typeof value.inventory === "number" &&
    Number.isInteger(value.inventory) &&
    value.inventory >= 0
  );
}

async function getCatalog(): Promise<Room[]> {
  const baseUrl = process.env.HOTEL_API_BASE_URL;
  if (!baseUrl) {
    return roomCatalog;
  }

  const data = await fetchHotelApiJson(baseUrl, "rooms");
  if (
    !Array.isArray(data) ||
    !data.every(isRoom) ||
    new Set(data.map((room) => room.id)).size !== data.length
  ) {
    throw new Error("Hotel API returned an invalid room list");
  }

  return data.map(({ id, name, description, price, maxGuests, inventory }) => ({
    id,
    name,
    description,
    price,
    maxGuests,
    inventory,
  }));
}

export async function getRooms(): Promise<Room[]> {
  const [catalog, stored] = await Promise.all([
    getCatalog(),
    listStoredRoomTypes(),
  ]);
  const rooms = new Map(catalog.map((room) => [room.id, room]));
  for (const { hideSamplePhoto, ...room } of stored) {
    const samplePhoto = hideSamplePhoto
      ? undefined
      : rooms.get(room.id)?.samplePhoto;
    rooms.set(room.id, { ...room, samplePhoto });
  }
  return [...rooms.values()];
}
