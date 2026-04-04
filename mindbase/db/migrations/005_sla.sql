-- Migration 005: SLA tracking

CREATE TABLE IF NOT EXISTS sla_definitions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  protocol_id UUID REFERENCES protocol_templates(id) ON DELETE CASCADE,
  task_path TEXT NOT NULL,
  deadline_expression TEXT NOT NULL,
  warning_threshold_percent INTEGER NOT NULL DEFAULT 80,
  escalation_channels JSONB NOT NULL DEFAULT '[]',
  escalation_role TEXT
);

CREATE INDEX IF NOT EXISTS idx_sla_protocol ON sla_definitions (protocol_id);

CREATE TABLE IF NOT EXISTS sla_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  process_id UUID REFERENCES processes(id) ON DELETE CASCADE,
  task_id UUID,
  event_type TEXT NOT NULL CHECK (event_type IN ('warning', 'breach', 'met')),
  deadline TIMESTAMPTZ NOT NULL,
  actual TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sla_events_process ON sla_events (process_id, event_type);
CREATE INDEX IF NOT EXISTS idx_sla_events_time ON sla_events (created_at DESC);
