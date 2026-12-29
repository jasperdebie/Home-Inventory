-- ============================================================
-- 033_restaurant_dish_price.sql
-- Voegt een optionele prijs in euro toe per gegeten gerecht.
-- ============================================================

ALTER TABLE restaurant_dishes
  ADD COLUMN IF NOT EXISTS price_eur NUMERIC(6, 2) CHECK (price_eur >= 0);
