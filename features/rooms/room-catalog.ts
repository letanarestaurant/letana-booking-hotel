import type { Room } from "./rooms.types";

export const roomCatalog: Room[] = [
  {
    id: "deluxe-king",
    name: "Deluxe King",
    description: "เตียงคิงไซซ์ 1 เตียง",
    price: 1490,
    maxGuests: 2,
    inventory: 4,
    samplePhoto: "/rooms/deluxe-king.webp",
  },
  {
    id: "deluxe-twin",
    name: "Deluxe Twin",
    description: "เตียงเดี่ยว 2 เตียง",
    price: 1690,
    maxGuests: 2,
    inventory: 3,
    samplePhoto: "/rooms/deluxe-twin.webp",
  },
  {
    id: "letana-suite",
    name: "Letana Suite",
    description: "เตียงคิงไซซ์และพื้นที่นั่งเล่น",
    price: 2490,
    maxGuests: 3,
    inventory: 2,
    samplePhoto: "/rooms/letana-suite.webp",
  },
];
