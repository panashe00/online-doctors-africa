CREATE TABLE provider_location_writes (
  actor_id uuid NOT NULL REFERENCES users(id),
  key text NOT NULL,
  fingerprint text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, key)
);
CREATE TRIGGER provider_location_writes_append_only
  BEFORE UPDATE OR DELETE ON provider_location_writes
  FOR EACH ROW EXECUTE FUNCTION prevent_booking_event_mutation();
