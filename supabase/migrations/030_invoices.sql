-- ============================================================
-- 030_invoices.sql
-- Module "Facturen": aankopen met aankoopdatum, winkel, garantie
-- en de factuur zelf (foto's en/of PDF's).
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE invoices (
  id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title                 TEXT        NOT NULL,
  store                 TEXT,
  purchase_date         DATE        NOT NULL,
  warranty_months       INT         CHECK (warranty_months > 0),
  warranty_until        DATE,
  warranty_until_manual BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (warranty_until IS NULL OR warranty_until >= purchase_date)
);

CREATE TABLE invoice_files (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID        NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  url        TEXT        NOT NULL,
  kind       TEXT        NOT NULL CHECK (kind IN ('image', 'pdf')),
  sort_order INT         NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_invoices_purchase_date  ON invoices(purchase_date DESC);
CREATE INDEX idx_invoices_warranty_until ON invoices(warranty_until);
CREATE INDEX idx_invoice_files_invoice   ON invoice_files(invoice_id, sort_order);

ALTER TABLE invoices      ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on invoices"      ON invoices      FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on invoice_files" ON invoice_files FOR ALL USING (true) WITH CHECK (true);
