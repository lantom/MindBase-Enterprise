-- Migration 003: Protocol Engine tables

-- Protocol templates
CREATE TABLE IF NOT EXISTS protocol_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  description TEXT,
  trigger_description TEXT,
  config JSONB NOT NULL DEFAULT '{}',
  input_schema JSONB NOT NULL DEFAULT '{}',
  nodes JSONB NOT NULL DEFAULT '[]',
  fragments JSONB,
  definitions JSONB,
  output_assembly JSONB,
  migration_from JSONB,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deprecated', 'draft')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_protocol_templates_name_version ON protocol_templates (name, version);
CREATE INDEX IF NOT EXISTS idx_protocol_templates_status ON protocol_templates (status);

-- Processes (instances of protocol templates)
CREATE TABLE IF NOT EXISTS processes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  protocol_id UUID NOT NULL REFERENCES protocol_templates(id),
  protocol_version TEXT NOT NULL,
  name TEXT NOT NULL,
  inputs JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'paused', 'completed', 'failed', 'cancelled')),
  started_by TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  parent_process_id UUID REFERENCES processes(id),
  migrated_from_id UUID REFERENCES processes(id),
  error TEXT,
  priority INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_processes_status ON processes (status);
CREATE INDEX IF NOT EXISTS idx_processes_protocol ON processes (protocol_id, status);
CREATE INDEX IF NOT EXISTS idx_processes_started ON processes (started_at DESC);

-- Tasks (nodes within a process)
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  process_id UUID NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  task_path TEXT NOT NULL,
  node_type TEXT NOT NULL CHECK (node_type IN ('task', 'gate', 'loop', 'subprocess', 'hitl', 'checkpoint')),
  name TEXT NOT NULL,
  agent TEXT,
  agent_version TEXT,
  prompt_template TEXT,
  input_mapping JSONB NOT NULL DEFAULT '{}',
  output_schema JSONB,
  resolved_inputs JSONB,
  output JSONB,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'ready', 'running', 'completed', 'failed', 'skipped', 'reverted', 'blocked')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  attempt INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  error TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  duration_ms INTEGER,
  checkpoint_policy TEXT CHECK (checkpoint_policy IN ('strict', 'retry', 'auto_approve', 'skip_with_audit')),
  checkpoint_criteria JSONB,
  hitl_config JSONB,
  gate_condition JSONB,
  loop_config JSONB,
  subprocess_config JSONB,
  sla_deadline TIMESTAMPTZ,
  sla_warning_sent BOOLEAN NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_process_path ON tasks (process_id, task_path);
CREATE INDEX IF NOT EXISTS idx_tasks_process_status ON tasks (process_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);

-- Task dependencies (DAG edges)
CREATE TABLE IF NOT EXISTS task_dependencies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  from_task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  to_task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  process_id UUID NOT NULL REFERENCES processes(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_task_deps_to ON task_dependencies (to_task_id);
CREATE INDEX IF NOT EXISTS idx_task_deps_from ON task_dependencies (from_task_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_task_deps_unique ON task_dependencies (from_task_id, to_task_id);

-- Task queue (PG-backed priority queue)
CREATE TABLE IF NOT EXISTS task_queue (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  process_id UUID NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  priority INTEGER NOT NULL DEFAULT 0,
  enqueued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_queue_priority ON task_queue (priority DESC, enqueued_at ASC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_task_queue_task ON task_queue (task_id);

-- HITL request sequence
CREATE SEQUENCE IF NOT EXISTS hitl_ticket_seq START 1;

-- HITL requests
CREATE TABLE IF NOT EXISTS hitl_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID REFERENCES tasks(id),
  process_id UUID NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  ticket_ref TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('approval', 'approval_with_edit', 'input_required', 'review')),
  channels JSONB NOT NULL DEFAULT '[]',
  message TEXT NOT NULL,
  required_role TEXT,
  min_approvals INTEGER NOT NULL DEFAULT 1,
  editable_fields JSONB,
  present_data JSONB,
  input_schema JSONB,
  task_output_snapshot JSONB,
  human_response JSONB,
  responses JSONB NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'edited', 'timeout', 'delegated')),
  timeout_at TIMESTAMPTZ,
  responded_at TIMESTAMPTZ,
  responded_by TEXT,
  delegated_to TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hitl_process ON hitl_requests (process_id, status);
CREATE INDEX IF NOT EXISTS idx_hitl_timeout ON hitl_requests (timeout_at) WHERE status = 'pending';

-- Agent registry
CREATE TABLE IF NOT EXISTS agent_registry (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  execution_mode TEXT NOT NULL DEFAULT 'react' CHECK (execution_mode IN ('react', 'single_shot', 'chain')),
  config JSONB NOT NULL DEFAULT '{}',
  system_prompt TEXT NOT NULL DEFAULT '',
  skills JSONB NOT NULL DEFAULT '[]',
  tools JSONB NOT NULL DEFAULT '[]',
  llm_provider TEXT,
  llm_model TEXT,
  max_tokens INTEGER NOT NULL DEFAULT 4096,
  temperature FLOAT NOT NULL DEFAULT 0.7,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deprecated', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_registry_id_version ON agent_registry (agent_id, version);
CREATE INDEX IF NOT EXISTS idx_agent_registry_status ON agent_registry (status);

-- Task executions (detailed audit per attempt)
CREATE TABLE IF NOT EXISTS task_executions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID REFERENCES tasks(id),
  process_id UUID NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  attempt INTEGER NOT NULL DEFAULT 1,
  context JSONB,
  constructed_prompt TEXT,
  agent_response_raw TEXT,
  parsed_output JSONB,
  validation_result JSONB,
  token_usage JSONB,
  duration_ms INTEGER,
  cost_usd FLOAT,
  status TEXT NOT NULL CHECK (status IN ('success', 'failure', 'timeout')),
  error TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_executions_task ON task_executions (task_id);
CREATE INDEX IF NOT EXISTS idx_task_executions_process ON task_executions (process_id, timestamp DESC);

-- Execution event log
CREATE TABLE IF NOT EXISTS execution_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID,
  process_id UUID REFERENCES processes(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  agent TEXT,
  details JSONB NOT NULL DEFAULT '{}',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exec_logs_process ON execution_logs (process_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_exec_logs_event ON execution_logs (event_type, timestamp DESC);

-- Loop iterations
CREATE TABLE IF NOT EXISTS loop_iterations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  loop_node UUID REFERENCES tasks(id),
  process_id UUID REFERENCES processes(id) ON DELETE CASCADE,
  index INTEGER NOT NULL,
  item JSONB,
  output JSONB,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'skipped')),
  attempt INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_loop_iter_node ON loop_iterations (loop_node, index);

-- Artifacts
CREATE TABLE IF NOT EXISTS artifacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes BIGINT,
  hash TEXT,
  storage_path TEXT NOT NULL,
  process_id UUID REFERENCES processes(id),
  task_id UUID REFERENCES tasks(id),
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_artifacts_process ON artifacts (process_id);

-- Process health
CREATE TABLE IF NOT EXISTS process_health (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  process_id UUID NOT NULL REFERENCES processes(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  stall_code TEXT,
  stall_reason TEXT,
  blocked_nodes JSONB,
  resolution_proposal TEXT,
  resolution_options JSONB,
  last_checked TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_process_health_process ON process_health (process_id);
