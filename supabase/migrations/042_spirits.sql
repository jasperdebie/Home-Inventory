-- ============================================================
-- 042_spirits.sql
-- Module "Whisky & Rum": collectie (in de kast), geproefde
-- flessen (gedronken) en verlanglijst (wil ik nog), inclusief
-- foto in GOOGLE_DRIVE_SPIRITS_FOLDER_ID, aankoop-/richtprijs,
-- score en smaaknotities.
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE IF NOT EXISTS spirits (
  id             UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  name           TEXT           NOT NULL,
  distillery     TEXT,
  category       TEXT           NOT NULL CHECK (category IN ('whisky', 'rum')),
  style          TEXT,
  country        TEXT,
  status         TEXT           NOT NULL DEFAULT 'in_stock'
                 CHECK (status IN ('in_stock', 'tasted', 'wishlist')),
  fill_level     TEXT
                 CHECK (fill_level IS NULL OR fill_level IN ('unopened', 'full', 'half', 'low')),
  age_years      INT            CHECK (age_years IS NULL OR (age_years >= 0 AND age_years <= 120)),
  abv            NUMERIC(4, 1)  CHECK (abv IS NULL OR (abv >= 0 AND abv <= 100)),
  volume_cl      INT            CHECK (volume_cl IS NULL OR (volume_cl > 0 AND volume_cl <= 1000)),
  price_eur      NUMERIC(10, 2) CHECK (price_eur IS NULL OR price_eur >= 0),
  shop           TEXT,
  rating         NUMERIC(3, 1)  CHECK (rating IS NULL OR (rating >= 0 AND rating <= 10)),
  tasted_at      DATE,
  tasting_notes  TEXT,
  photo_url      TEXT,
  created_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spirits_status   ON spirits(status);
CREATE INDEX IF NOT EXISTS idx_spirits_category ON spirits(category);

ALTER TABLE spirits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on spirits"
  ON spirits FOR ALL USING (true) WITH CHECK (true);
