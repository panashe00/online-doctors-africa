CREATE TYPE "EntityPharmacyStatus" AS ENUM ('none', 'pending', 'approved', 'rejected', 'revoked');
CREATE TYPE "EntityMemberRole" AS ENUM ('admin', 'staff');
CREATE TYPE "EntityMemberStatus" AS ENUM ('invited', 'active', 'declined', 'revoked');
CREATE TYPE "AffiliationStatus" AS ENUM ('pending', 'active', 'declined', 'revoked');
CREATE TYPE "OrderStatus" AS ENUM ('draft', 'quote_pending', 'quoted', 'awaiting_payment', 'paid', 'confirmed', 'preparing', 'ready', 'dispatched', 'delivered', 'declined', 'cancelled', 'failed');

CREATE TABLE entities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  name text NOT NULL,
  registered_name text NOT NULL,
  pharmacy_department_status "EntityPharmacyStatus" NOT NULL DEFAULT 'none',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX entities_type_name_idx ON entities(type, name);

CREATE TABLE entity_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id uuid NOT NULL REFERENCES entities(id),
  user_id uuid NOT NULL REFERENCES users(id),
  role "EntityMemberRole" NOT NULL DEFAULT 'staff',
  status "EntityMemberStatus" NOT NULL DEFAULT 'invited',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(entity_id, user_id)
);
CREATE INDEX entity_members_user_status_idx ON entity_members(user_id, status);

CREATE TABLE affiliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_entity_id uuid NOT NULL REFERENCES entities(id),
  target_entity_id uuid REFERENCES entities(id),
  target_user_id uuid REFERENCES users(id),
  type text NOT NULL DEFAULT 'partner',
  status "AffiliationStatus" NOT NULL DEFAULT 'pending',
  invited_by_user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT affiliation_one_target CHECK ((target_entity_id IS NOT NULL)::int + (target_user_id IS NOT NULL)::int = 1),
  CONSTRAINT affiliation_not_self CHECK (target_entity_id IS NULL OR target_entity_id <> source_entity_id)
);
CREATE INDEX affiliations_source_status_idx ON affiliations(source_entity_id, status);
CREATE INDEX affiliations_target_status_idx ON affiliations(target_entity_id, status);
CREATE INDEX affiliations_user_status_idx ON affiliations(target_user_id, status);

CREATE TABLE entity_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id uuid NOT NULL REFERENCES entities(id),
  name text NOT NULL,
  description text NOT NULL,
  amount bigint NOT NULL CHECK (amount >= 0),
  currency "LedgerCurrency" NOT NULL,
  duration_min integer CHECK (duration_min > 0),
  capacity integer NOT NULL DEFAULT 1 CHECK (capacity > 0),
  active boolean NOT NULL DEFAULT true
);
CREATE INDEX entity_services_entity_active_idx ON entity_services(entity_id, active);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id uuid NOT NULL REFERENCES entities(id),
  name text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  amount bigint NOT NULL CHECK (amount >= 0),
  currency "LedgerCurrency" NOT NULL,
  active boolean NOT NULL DEFAULT true
);
CREATE INDEX products_entity_active_idx ON products(entity_id, active);

CREATE TABLE inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL UNIQUE REFERENCES products(id),
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES users(id),
  entity_id uuid NOT NULL REFERENCES entities(id),
  type text NOT NULL,
  status "OrderStatus" NOT NULL DEFAULT 'draft',
  amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency "LedgerCurrency" NOT NULL,
  payment_intent_id uuid UNIQUE,
  prescription_id uuid REFERENCES prescriptions(id),
  fulfillment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_patient_created_idx ON orders(patient_id, created_at);
CREATE INDEX orders_entity_status_created_idx ON orders(entity_id, status, created_at);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  product_id uuid REFERENCES products(id),
  service_id uuid REFERENCES entity_services(id),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_amount bigint NOT NULL CHECK (unit_amount >= 0),
  currency "LedgerCurrency" NOT NULL,
  CONSTRAINT order_item_one_kind CHECK ((product_id IS NOT NULL)::int + (service_id IS NOT NULL)::int <= 1)
);
CREATE INDEX order_items_order_idx ON order_items(order_id);

CREATE TABLE order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  status "OrderStatus" NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX order_events_order_created_idx ON order_events(order_id, created_at);
CREATE FUNCTION prevent_order_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'order_events are append-only'; END;
$$;
CREATE TRIGGER order_events_append_only BEFORE UPDATE OR DELETE ON order_events FOR EACH ROW EXECUTE FUNCTION prevent_order_event_mutation();

CREATE TABLE entity_pharmacy_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_id uuid NOT NULL REFERENCES entities(id),
  applicant_id uuid NOT NULL REFERENCES users(id),
  submission_id uuid REFERENCES verification_submissions(id),
  status "EntityPharmacyStatus" NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(entity_id, submission_id)
);
CREATE INDEX entity_pharmacy_verifications_status_idx ON entity_pharmacy_verifications(status, updated_at);

ALTER TABLE pharmacy_quotes ADD COLUMN order_id uuid REFERENCES orders(id);
ALTER TABLE pharmacy_quotes ADD COLUMN amount bigint NOT NULL DEFAULT 0 CHECK (amount >= 0);
ALTER TABLE pharmacy_quotes ADD COLUMN currency "LedgerCurrency" NOT NULL DEFAULT 'USD';
ALTER TABLE pharmacy_quotes ADD COLUMN status text NOT NULL DEFAULT 'pending';
