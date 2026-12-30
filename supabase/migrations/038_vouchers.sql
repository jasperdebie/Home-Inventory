-- ============================================================
-- 038_vouchers.sql
-- Module "Kadobonnen": winkel, begin- en restbedrag, boncode/pin,
-- vervaldatum (30-dagen waarschuwing), eigenaar, van wie gekregen
-- en bijlagen (foto/PDF in GOOGLE_DRIVE_VOUCHERS_FOLDER_ID).
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE vouchers (
  id                   UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  store                TEXT           NOT NULL,
  title                TEXT,
  initial_amount_eur   NUMERIC(10, 2) CHECK (initial_amount_eur >= 0),
  remaining_amount_eur NUMERIC(10, 2) CHECK (remaining_amount_eur >= 0),
  code                 TEXT,
  pin                  TEXT,
  owner                TEXT           NOT NULL DEFAULT 'shared'
                       CHECK (owner IN ('shared', 'person_1', 'person_2')),
  received_from        TEXT,
  received_date        DATE,
  expires_at           DATE,
  status               TEXT           NOT NULL DEFAULT 'active'
                       CHECK (status IN ('active', 'used', 'expired')),
  notes                TEXT,
  files                JSONB          NOT NULL DEFAULT '[]'::jsonb,
  created_at           TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_vouchers_status     ON vouchers(status);
CREATE INDEX idx_vouchers_expires_at ON vouchers(expires_at);

ALTER TABLE vouchers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on vouchers" ON vouchers FOR ALL USING (true) WITH CHECK (true);
