ALTER TABLE orders ALTER COLUMN entity_id DROP NOT NULL;
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'requested';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'accepted';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'en_route';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'arrival_verified';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'in_progress';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'completed';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'payment_expired';

CREATE TABLE booking_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES provider_profiles(id),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT booking_slot_valid_window CHECK (ends_at > starts_at),
  CONSTRAINT booking_slot_provider_start_unique UNIQUE (provider_id, starts_at)
);
CREATE INDEX booking_slots_provider_window_idx ON booking_slots(provider_id, starts_at, ends_at);

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id),
  patient_id uuid NOT NULL REFERENCES users(id),
  provider_id uuid NOT NULL REFERENCES provider_profiles(id),
  kind text NOT NULL CHECK (kind IN ('in_person', 'home_visit')),
  slot_id uuid UNIQUE REFERENCES booking_slots(id),
  requested_slot_id uuid NOT NULL REFERENCES booking_slots(id),
  status text NOT NULL,
  hold_id uuid REFERENCES holds(id),
  payment_deadline timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT home_visit_has_no_slot CHECK (kind <> 'home_visit' OR slot_id IS NULL),
  CONSTRAINT in_person_has_requested_slot CHECK (kind <> 'in_person' OR requested_slot_id IS NOT NULL)
);
CREATE INDEX bookings_patient_created_idx ON bookings(patient_id, created_at);
CREATE INDEX bookings_provider_status_created_idx ON bookings(provider_id, status, created_at);
CREATE INDEX bookings_payment_deadline_idx ON bookings(status, payment_deadline) WHERE payment_deadline IS NOT NULL;

CREATE TABLE arrival_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);

CREATE TABLE visit_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
  exact_address text NOT NULL,
  masked_area text NOT NULL,
  location geography(Point, 4326) NOT NULL
);
CREATE INDEX visit_locations_location_gix ON visit_locations USING gist(location);

CREATE TABLE location_pings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid REFERENCES bookings(id),
  provider_id uuid NOT NULL REFERENCES provider_profiles(id),
  location geography(Point, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX location_pings_booking_created_idx ON location_pings(booking_id, created_at DESC);
CREATE INDEX location_pings_provider_created_idx ON location_pings(provider_id, created_at DESC);
CREATE INDEX location_pings_location_gix ON location_pings USING gist(location);

CREATE TABLE booking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_events_booking_created_idx ON booking_events(booking_id, created_at);
CREATE FUNCTION prevent_booking_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'booking_events are append-only'; END;
$$;
CREATE TRIGGER booking_events_append_only BEFORE UPDATE OR DELETE ON booking_events FOR EACH ROW EXECUTE FUNCTION prevent_booking_event_mutation();

CREATE TABLE booking_writes (
  actor_id uuid NOT NULL REFERENCES users(id),
  key text NOT NULL,
  fingerprint text NOT NULL,
  reference_id uuid NOT NULL REFERENCES bookings(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, key)
);
