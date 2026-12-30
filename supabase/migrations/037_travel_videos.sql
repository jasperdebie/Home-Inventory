-- ============================================================
-- 037_travel_videos.sql
-- Module "Reisfilmpjes": optionele eigen titel, reisdatum,
-- locatie en beschrijving gekoppeld aan Google Drive-bestands-ID's.
-- De video's zelf staan in GOOGLE_DRIVE_TRAVEL_VIDEOS_FOLDER_ID.
-- Open beleid: PIN-authenticatie wordt afgehandeld op app-niveau.
-- ============================================================

CREATE TABLE travel_video_meta (
  drive_file_id TEXT        PRIMARY KEY,
  title         TEXT,
  trip_date     DATE,
  location      TEXT,
  description   TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE travel_video_meta ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all on travel_video_meta" ON travel_video_meta FOR ALL USING (true) WITH CHECK (true);
