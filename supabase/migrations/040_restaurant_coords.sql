-- ============================================================
-- 040_restaurant_coords.sql
-- Voegt GPS-coördinaten toe aan restaurants voor de
-- interactieve OpenStreetMap-kaartweergave.
-- ============================================================

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS latitude  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
