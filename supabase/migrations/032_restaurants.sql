-- ============================================================
-- 032_restaurants.sql
-- Module "Restaurants": verlanglijst en bezochte restaurants,
-- aparte scores op 10 per persoon, bezoeken per datum en
-- gegeten gerechten met foto's (opgeslagen in Google Drive).
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE restaurants (
  id             UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  name           TEXT          NOT NULL,
  status         TEXT          NOT NULL DEFAULT 'wishlist' CHECK (status IN ('wishlist', 'visited')),
  city           TEXT,
  cuisine        TEXT,
  price_range    SMALLINT      CHECK (price_range BETWEEN 1 AND 4),
  website        TEXT,
  notes          TEXT,
  score_person_1 NUMERIC(3, 1) CHECK (score_person_1 >= 0 AND score_person_1 <= 10),
  score_person_2 NUMERIC(3, 1) CHECK (score_person_2 >= 0 AND score_person_2 <= 10),
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE TABLE restaurant_visits (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID        NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  visit_date    DATE        NOT NULL,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE restaurant_dishes (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id   UUID        NOT NULL REFERENCES restaurant_visits(id) ON DELETE CASCADE,
  name       TEXT        NOT NULL,
  eaten_by   TEXT        CHECK (eaten_by IN ('person_1', 'person_2', 'shared')),
  photo_url  TEXT,
  notes      TEXT,
  sort_order INT         NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_restaurants_status        ON restaurants(status);
CREATE INDEX idx_restaurant_visits_rest    ON restaurant_visits(restaurant_id, visit_date DESC);
CREATE INDEX idx_restaurant_dishes_visit   ON restaurant_dishes(visit_id, sort_order);

ALTER TABLE restaurants       ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE restaurant_dishes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on restaurants"       ON restaurants       FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on restaurant_visits" ON restaurant_visits FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all on restaurant_dishes" ON restaurant_dishes FOR ALL USING (true) WITH CHECK (true);
