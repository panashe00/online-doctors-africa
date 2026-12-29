ALTER TABLE bookings
  ADD COLUMN reason_encrypted TEXT,
  ADD COLUMN preferred_start_at TIMESTAMPTZ,
  ADD COLUMN preferred_end_at TIMESTAMPTZ,
  ADD CONSTRAINT booking_preferred_window_order CHECK (
    preferred_start_at IS NULL OR preferred_end_at IS NULL OR preferred_end_at > preferred_start_at
  );
ALTER TABLE bookings
  ADD COLUMN service_id UUID,
  ADD CONSTRAINT bookings_service_id_fkey
  FOREIGN KEY (service_id) REFERENCES provider_services(id);

ALTER TABLE visit_locations
  ALTER COLUMN exact_address DROP NOT NULL,
  ADD COLUMN address_ciphertext TEXT;
