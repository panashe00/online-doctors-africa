CREATE TABLE entity_pharmacy_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id uuid NOT NULL REFERENCES entities(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  status "EntityPharmacyStatus" NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entity_pharmacy_events_entity_created_idx ON entity_pharmacy_events(entity_id, created_at);
CREATE FUNCTION prevent_entity_pharmacy_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'entity_pharmacy_events are append-only'; END;
$$;
CREATE TRIGGER entity_pharmacy_events_append_only BEFORE UPDATE OR DELETE ON entity_pharmacy_events FOR EACH ROW EXECUTE FUNCTION prevent_entity_pharmacy_event_mutation();
