CREATE TYPE "DiscoveryAvailability" AS ENUM ('online', 'offline', 'paused');
CREATE TABLE specialties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  label text NOT NULL
);
CREATE TABLE discovery_profiles (
  "profileId" uuid PRIMARY KEY REFERENCES provider_profiles(id),
  "displayName" text NOT NULL CHECK (length("displayName") BETWEEN 1 AND 120),
  bio text NOT NULL CHECK (length(bio) <= 2000),
  "specialtyId" uuid NOT NULL REFERENCES specialties(id),
  availability "DiscoveryAvailability" NOT NULL DEFAULT 'offline',
  formats text[] NOT NULL DEFAULT '{}',
  "searchText" text NOT NULL DEFAULT '',
  "searchVector" tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, "searchText")) STORED
);
CREATE INDEX discovery_profiles_specialty_idx ON discovery_profiles ("specialtyId");
CREATE INDEX discovery_profiles_availability_idx ON discovery_profiles (availability, "profileId");
CREATE INDEX discovery_profiles_search_idx ON discovery_profiles USING gin ("searchVector");
CREATE TABLE provider_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "profileId" uuid NOT NULL REFERENCES discovery_profiles("profileId") ON DELETE CASCADE,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  "minorUnits" bigint NOT NULL CHECK ("minorUnits" >= 0 AND "minorUnits" <= 999999999999999),
  currency "LedgerCurrency" NOT NULL
);
CREATE INDEX provider_services_fee_idx ON provider_services ("profileId", currency, "minorUnits");
CREATE TABLE provider_languages (
  "profileId" uuid NOT NULL REFERENCES discovery_profiles("profileId") ON DELETE CASCADE,
  language text NOT NULL,
  PRIMARY KEY ("profileId", language)
);
CREATE INDEX provider_languages_language_idx ON provider_languages (language, "profileId");
