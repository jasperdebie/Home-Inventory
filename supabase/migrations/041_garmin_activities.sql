-- ============================================================
-- 041_garmin_activities.sql
-- Blijvende opslag van Garmin Connect-activiteiten per sporter,
-- zodat de jaartelling (bv. 1.000 activiteiten samen in 2027)
-- behouden blijft zodra activiteiten uit de laatste-10 lijst
-- van Home Assistant verdwijnen.
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE IF NOT EXISTS garmin_activities (
  athlete_id       TEXT           NOT NULL,
  activity_id      TEXT           NOT NULL,
  activity_year    INT            NOT NULL,
  name             TEXT           NOT NULL,
  activity_type    TEXT           NOT NULL,
  start_time       TIMESTAMPTZ    NOT NULL,
  distance_meters  INT            NOT NULL DEFAULT 0,
  duration_seconds INT            NOT NULL DEFAULT 0,
  calories         INT,
  average_hr       INT,
  max_hr           INT,
  elevation_gain   NUMERIC(10, 2),
  steps            INT,
  synced_at        TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  PRIMARY KEY (athlete_id, activity_id)
);

CREATE INDEX IF NOT EXISTS idx_garmin_activities_year_athlete
  ON garmin_activities(activity_year, athlete_id, start_time DESC);

ALTER TABLE garmin_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on garmin_activities"
  ON garmin_activities FOR ALL USING (true) WITH CHECK (true);
