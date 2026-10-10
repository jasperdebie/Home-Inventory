-- ============================================================
-- 028_tasks_once.sql
-- Eenmalige taken: schema-soort 'once'. De datum staat in start_date;
-- every_n en unit krijgen een vaste waarde (1, 'day') en worden genegeerd.
-- Na afvinken wordt de taak gearchiveerd ("afgewerkt").
-- ============================================================

ALTER TABLE tasks DROP CONSTRAINT tasks_schedule_type_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_schedule_type_check
  CHECK (schedule_type IN ('fixed', 'interval', 'once'));
