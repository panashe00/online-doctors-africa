CREATE TYPE "QuoteItemAvailability" AS ENUM ('in_stock', 'substitute', 'unavailable');
CREATE TABLE pharmacy_quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES pharmacy_quotes(id),
  prescription_item_id uuid NOT NULL REFERENCES prescription_items(id),
  amount bigint NOT NULL CHECK (amount >= 0),
  currency "LedgerCurrency" NOT NULL,
  availability "QuoteItemAvailability" NOT NULL,
  substitution_notes text,
  UNIQUE(quote_id, prescription_item_id)
);
