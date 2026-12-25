-- ============================================================
-- 029_christmas_cards.sql
-- Per huishouden en per jaar bijhouden of we een kerstkaartje
-- ontvangen hebben. Een rij = "ontvangen in dat jaar".
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE household_christmas_cards (
  household_id UUID        NOT NULL REFERENCES people_households(id) ON DELETE CASCADE,
  year         INT         NOT NULL,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (household_id, year)
);

ALTER TABLE household_christmas_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all on household_christmas_cards" ON household_christmas_cards FOR ALL USING (true) WITH CHECK (true);
