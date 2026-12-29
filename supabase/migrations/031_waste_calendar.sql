-- ============================================================
-- 031_waste_calendar.sql
-- Automatische afvalkalender via Recycle! (Fost Plus):
-- adresinstellingen (1 rij) + afgevinkte ophalingen ("staat buiten").
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE waste_settings (
  id                  INT         PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  zipcode_id          TEXT        NOT NULL,
  postal_code         TEXT        NOT NULL,
  city_name           TEXT        NOT NULL,
  street_id           TEXT        NOT NULL,
  street_name         TEXT        NOT NULL,
  house_number        TEXT        NOT NULL,
  morning_cutoff_hour INT         NOT NULL DEFAULT 10 CHECK (morning_cutoff_hour >= 0 AND morning_cutoff_hour <= 23),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE waste_acknowledgements (
  collection_date DATE        NOT NULL,
  fraction_id     TEXT        NOT NULL,
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (collection_date, fraction_id)
);

CREATE INDEX idx_waste_ack_date ON waste_acknowledgements(collection_date);

ALTER TABLE waste_settings         ENABLE ROW LEVEL SECURITY;
ALTER TABLE waste_acknowledgements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on waste_settings"         ON waste_settings         FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on waste_acknowledgements" ON waste_acknowledgements FOR ALL USING (true) WITH CHECK (true);
