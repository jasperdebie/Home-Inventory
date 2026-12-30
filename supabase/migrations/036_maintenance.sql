-- ============================================================
-- 036_maintenance.sql
-- Module "Woningonderhoud & Klusjes":
-- 1) Periodiek onderhoud met interval, vakman, logboek en factuur-link
-- 2) Gedeelde klusjes-backlog met status, prioriteit, budget en foto's
-- Foto's worden opgeslagen in Google Drive (GOOGLE_DRIVE_MAINTENANCE_FOLDER_ID).
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE maintenance_items (
  id                 UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  title              TEXT           NOT NULL,
  area               TEXT           NOT NULL DEFAULT 'general',
  interval_months    INT            NOT NULL CHECK (interval_months >= 1 AND interval_months <= 120),
  last_done_date     DATE,
  next_due_date      DATE           NOT NULL,
  provider           TEXT,
  estimated_cost_eur NUMERIC(10, 2) CHECK (estimated_cost_eur >= 0),
  notes              TEXT,
  photo_url          TEXT,
  created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE TABLE maintenance_logs (
  id         UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id    UUID           NOT NULL REFERENCES maintenance_items(id) ON DELETE CASCADE,
  done_date  DATE           NOT NULL,
  provider   TEXT,
  cost_eur   NUMERIC(10, 2) CHECK (cost_eur >= 0),
  invoice_id UUID           REFERENCES invoices(id) ON DELETE SET NULL,
  photo_url  TEXT,
  notes      TEXT,
  created_at TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE TABLE house_projects (
  id                 UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  title              TEXT           NOT NULL,
  area               TEXT           NOT NULL DEFAULT 'general',
  status             TEXT           NOT NULL DEFAULT 'idea'
                     CHECK (status IN ('idea', 'planned', 'in_progress', 'done')),
  priority           TEXT           NOT NULL DEFAULT 'medium'
                     CHECK (priority IN ('low', 'medium', 'high')),
  estimated_cost_eur NUMERIC(10, 2) CHECK (estimated_cost_eur >= 0),
  actual_cost_eur    NUMERIC(10, 2) CHECK (actual_cost_eur >= 0),
  target_date        DATE,
  invoice_id         UUID           REFERENCES invoices(id) ON DELETE SET NULL,
  notes              TEXT,
  photos             JSONB          NOT NULL DEFAULT '[]'::jsonb,
  created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_maintenance_items_due   ON maintenance_items(next_due_date ASC);
CREATE INDEX idx_maintenance_logs_item   ON maintenance_logs(item_id, done_date DESC);
CREATE INDEX idx_house_projects_status   ON house_projects(status, priority);

ALTER TABLE maintenance_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_logs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE house_projects    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on maintenance_items" ON maintenance_items FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on maintenance_logs"  ON maintenance_logs  FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on house_projects"    ON house_projects    FOR ALL USING (true) WITH CHECK (true);
