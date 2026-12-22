export const schemaStatements = [
  `CREATE TABLE IF NOT EXISTS booking_settings (
    id integer PRIMARY KEY CHECK (id = 1),
    is_open boolean NOT NULL,
    qr_image bytea
  )`,
  `ALTER TABLE booking_settings
    ADD COLUMN IF NOT EXISTS hero_image bytea,
    ADD COLUMN IF NOT EXISTS hero_image_version uuid,
    ADD COLUMN IF NOT EXISTS advance_booking_months smallint CHECK (advance_booking_months >= 0)`,
  `CREATE TABLE IF NOT EXISTS hotel_room_types (
    id text PRIMARY KEY,
    name text NOT NULL,
    description text NOT NULL,
    price integer NOT NULL CHECK (price BETWEEN 1 AND 1000000),
    max_guests integer NOT NULL CHECK (max_guests BETWEEN 1 AND 30),
    inventory integer NOT NULL CHECK (inventory >= 0),
    photo bytea,
    photo_version uuid UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE hotel_room_types
    ADD COLUMN IF NOT EXISTS hide_sample_photo boolean NOT NULL DEFAULT false`,
  `CREATE TABLE IF NOT EXISTS hotel_room_photos (
    version uuid PRIMARY KEY,
    room_id text NOT NULL REFERENCES hotel_room_types(id) ON DELETE CASCADE,
    photo bytea NOT NULL,
    position bigint GENERATED ALWAYS AS IDENTITY
  )`,
  `CREATE INDEX IF NOT EXISTS hotel_room_photos_room_idx ON hotel_room_photos (room_id, position)`,
  `CREATE TABLE IF NOT EXISTS bookings (
    reference text PRIMARY KEY,
    request_id uuid NOT NULL UNIQUE,
    room_id text NOT NULL,
    room_name text NOT NULL,
    check_in date NOT NULL,
    check_out date NOT NULL CHECK (check_out > check_in),
    guests integer NOT NULL CHECK (guests > 0),
    guest_name text NOT NULL,
    phone text NOT NULL,
    total integer NOT NULL CHECK (total >= 0),
    status text NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending', 'confirmed', 'cancelled')),
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS bookings_stay_idx ON bookings (room_id, check_in, check_out)
    WHERE status IN ('pending', 'confirmed')`,
  `CREATE INDEX IF NOT EXISTS bookings_confirmed_check_in_idx ON bookings (check_in)
    WHERE status = 'confirmed'`,
  `ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS slip_check_after timestamptz,
    ADD COLUMN IF NOT EXISTS payment_due_at timestamptz,
    ADD COLUMN IF NOT EXISTS payment_review_at timestamptz,
    ADD COLUMN IF NOT EXISTS payment_expired boolean NOT NULL DEFAULT false`,
  `CREATE INDEX IF NOT EXISTS bookings_payment_due_idx ON bookings (payment_due_at)
    WHERE status = 'pending' AND payment_review_at IS NULL AND payment_due_at IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS verified_booking_slips (
    booking_reference text PRIMARY KEY REFERENCES bookings(reference),
    sender_bank text NOT NULL,
    transfer_reference text NOT NULL,
    transferred_at timestamptz NOT NULL,
    verified_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (sender_bank, transfer_reference)
  )`,
  `CREATE TABLE IF NOT EXISTS manual_booking_slips (
    booking_reference text PRIMARY KEY REFERENCES bookings(reference) ON DELETE CASCADE,
    image bytea NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash text PRIMARY KEY,
    expires_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_login_attempts (
    client_key text PRIMARY KEY,
    attempts integer NOT NULL,
    expires_at timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS booking_lookup_attempts (
    client_key text PRIMARY KEY,
    attempts integer NOT NULL,
    expires_at timestamptz NOT NULL
  )`,
];
