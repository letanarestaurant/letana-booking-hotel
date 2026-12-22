export const maxRoomPhotoUploadBytes = 4_000_000;

export type Room = {
  id: string;
  name: string;
  description: string;
  price: number;
  maxGuests: number;
  inventory: number;
  photoVersions?: string[];
  samplePhoto?: string;
};

export function roomPhotoUrl(version: string) {
  return `/api/hotel-images/${version}`;
}

export function roomPhotoUrls(room: Room) {
  return room.photoVersions?.length
    ? room.photoVersions.map(roomPhotoUrl)
    : room.samplePhoto
      ? [room.samplePhoto]
      : [];
}
