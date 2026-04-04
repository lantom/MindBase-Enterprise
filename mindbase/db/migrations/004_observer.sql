-- Migration 004: Observer system tables

CREATE TABLE IF NOT EXISTS observations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  process_id UUID REFERENCES processes(id) ON DELETE SET NULL,
  task_id UUID,
  metric_type TEXT NOT NULL,
  value JSONB NOT NULL,
  agent TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_observations_metric_time ON observations (metric_type, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_observations_process ON observations (process_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_observations_agent ON observations (agent, timestamp DESC);

CREATE TABLE IF NOT EXISTS observer_notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  scope TEXT NOT NULL,
  scope_ref TEXT,
  category TEXT NOT NULL,
  content TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  evidence JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_observer_notes_scope ON observer_notes (scope, category);
CREATE INDEX IF NOT EXISTS idx_observer_notes_severity ON observer_notes (severity, created_at DESC);

CREATE TABLE IF NOT EXISTS observer_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL UNIQUE,
  metric_type TEXT NOT NULL,
  condition TEXT NOT NULL,
  action_type TEXT NOT NULL CHECK (action_type IN ('notify', 'log_note', 'auto_retry', 'auto_fallback')),
  channels JSONB NOT NULL DEFAULT '[]',
  message_template TEXT,
  enabled BOOLEAN NOT NULL DEFAULT true,
  last_triggered TIMESTAMPTZ,
  cooldown_minutes INTEGER NOT NULL DEFAULT 60
);

CREATE TABLE IF NOT EXISTS observer_proposals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  type TEXT NOT NULL CHECK (type IN ('prompt_tuning', 'model_swap', 'new_agent_variant', 'decommission_agent', 'adjust_checkpoint')),
  agent_id TEXT,
  description TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '{}',
  proposed_change JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'applied')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by TEXT,
  applied_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_proposals_status ON observer_proposals (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proposals_agent ON observer_proposals (agent_id, status);
