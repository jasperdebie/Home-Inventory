-- ============================================================
-- 034_subscriptions.sql
-- Module "Abonnementen & Vaste kosten": terugkerende kosten met
-- maand-/jaartotalen, verdeling per persoon, opzegtermijn,
-- klantenzone-link en 30-dagen verlengingswaarschuwingen.
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE subscriptions (
  id            UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT           NOT NULL,
  provider      TEXT,
  category      TEXT           NOT NULL DEFAULT 'other',
  amount_eur    NUMERIC(10, 2) NOT NULL CHECK (amount_eur >= 0),
  billing_cycle TEXT           NOT NULL DEFAULT 'monthly'
                CHECK (billing_cycle IN ('monthly', 'quarterly', 'semi_annual', 'yearly')),
  owner         TEXT           NOT NULL DEFAULT 'shared'
                CHECK (owner IN ('shared', 'person_1', 'person_2')),
  status        TEXT           NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'paused', 'cancelled')),
  renewal_date  DATE,
  notice_days   INT            NOT NULL DEFAULT 0 CHECK (notice_days >= 0 AND notice_days <= 365),
  auto_renew    BOOLEAN        NOT NULL DEFAULT TRUE,
  manage_url    TEXT,
  notes         TEXT,
  created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subscriptions_status       ON subscriptions(status);
CREATE INDEX idx_subscriptions_renewal_date ON subscriptions(renewal_date);

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on subscriptions" ON subscriptions FOR ALL USING (true) WITH CHECK (true);
