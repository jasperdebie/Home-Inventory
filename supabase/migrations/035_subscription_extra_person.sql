-- ============================================================
-- 035_subscription_extra_person.sql
-- Voegt een optionele 3e persoon toe waarmee een abonnement
-- gedeeld wordt (naam).
-- ============================================================

ALTER TABLE subscriptions
  ADD COLUMN IF NOT EXISTS shared_with TEXT;
