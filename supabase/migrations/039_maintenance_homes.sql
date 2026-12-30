-- ============================================================
-- 039_maintenance_homes.sql
-- Voegt ondersteuning voor meerdere woningen toe aan
-- "Woningonderhoud & Klusjes" (standaard 2 woningen, hernoembaar).
-- ============================================================

CREATE TABLE IF NOT EXISTS maintenance_homes (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT        NOT NULL,
  address    TEXT,
  sort_order INT         NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO maintenance_homes (name, sort_order)
SELECT v.name, v.sort_order
FROM (VALUES ('Woning 1', 0), ('Woning 2', 1)) AS v(name, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM maintenance_homes);

ALTER TABLE maintenance_items
  ADD COLUMN IF NOT EXISTS home_id UUID REFERENCES maintenance_homes(id) ON DELETE SET NULL;

ALTER TABLE house_projects
  ADD COLUMN IF NOT EXISTS home_id UUID REFERENCES maintenance_homes(id) ON DELETE SET NULL;

UPDATE maintenance_items
SET home_id = (SELECT id FROM maintenance_homes ORDER BY sort_order ASC, created_at ASC LIMIT 1)
WHERE home_id IS NULL;

UPDATE house_projects
SET home_id = (SELECT id FROM maintenance_homes ORDER BY sort_order ASC, created_at ASC LIMIT 1)
WHERE home_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_maintenance_items_home ON maintenance_items(home_id);
CREATE INDEX IF NOT EXISTS idx_house_projects_home    ON house_projects(home_id);

ALTER TABLE maintenance_homes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'maintenance_homes' AND policyname = 'Allow all on maintenance_homes'
  ) THEN
    CREATE POLICY "Allow all on maintenance_homes" ON maintenance_homes FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
