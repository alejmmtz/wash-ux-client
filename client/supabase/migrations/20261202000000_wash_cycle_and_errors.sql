alter table public."wash-machine"
  add column if not exists cycle_ends_at timestamptz,
  add column if not exists paused_seconds integer check (paused_seconds >= 0),
  add column if not exists active_error jsonb;
