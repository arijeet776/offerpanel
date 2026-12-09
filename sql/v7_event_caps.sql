-- v7: event caps (safe to re-run)
-- The cap itself is stored inside campaigns.events (each event gets a "cap" number), so only the pause reason needs a column.
alter table campaigns add column if not exists paused_reason text;
