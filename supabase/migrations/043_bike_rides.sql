-- ============================================================
-- 043_bike_rides.sql
-- Module "Fietsvergoeding": per rit de datum, wie er fietste,
-- het aantal kilometer en de vergoeding per kilometer.
-- Het tarief wordt per rit bewaard zodat oude ritten hun tarief
-- behouden wanneer het wettelijke tarief verandert.
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE bike_rides (
  id              UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_date       DATE           NOT NULL,
  person          TEXT           NOT NULL
                  CHECK (person IN ('person_1', 'person_2')),
  distance_km     NUMERIC(8, 2)  NOT NULL CHECK (distance_km > 0),
  rate_eur_per_km NUMERIC(6, 4)  NOT NULL CHECK (rate_eur_per_km >= 0),
  notes           TEXT,
  created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bike_rides_ride_date ON bike_rides(ride_date);
CREATE INDEX idx_bike_rides_person    ON bike_rides(person);

ALTER TABLE bike_rides ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on bike_rides" ON bike_rides FOR ALL USING (true) WITH CHECK (true);
