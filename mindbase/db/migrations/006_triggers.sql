-- Migration 006: LISTEN/NOTIFY triggers and audit triggers

-- Task status change notification
CREATE OR REPLACE FUNCTION notify_task_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM pg_notify(
      'task_status_changed',
      json_build_object(
        'taskId', NEW.id,
        'processId', NEW.process_id,
        'taskPath', NEW.task_path,
        'oldStatus', OLD.status,
        'newStatus', NEW.status
      )::text
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_task_status_change ON tasks;
CREATE TRIGGER trg_task_status_change
  AFTER UPDATE OF status ON tasks
  FOR EACH ROW EXECUTE FUNCTION notify_task_status_change();

-- HITL status change notification
CREATE OR REPLACE FUNCTION notify_hitl_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM pg_notify(
      'hitl_status_changed',
      json_build_object(
        'hitlId', NEW.id,
        'processId', NEW.process_id,
        'ticketRef', NEW.ticket_ref,
        'oldStatus', OLD.status,
        'newStatus', NEW.status,
        'respondedBy', NEW.responded_by
      )::text
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_hitl_status_change ON hitl_requests;
CREATE TRIGGER trg_hitl_status_change
  AFTER UPDATE OF status ON hitl_requests
  FOR EACH ROW EXECUTE FUNCTION notify_hitl_status_change();

-- Observer proposal status change notification
CREATE OR REPLACE FUNCTION notify_proposal_status_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM pg_notify(
      'proposal_status_changed',
      json_build_object(
        'proposalId', NEW.id,
        'type', NEW.type,
        'oldStatus', OLD.status,
        'newStatus', NEW.status,
        'approvedBy', NEW.approved_by
      )::text
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_proposal_status_change ON observer_proposals;
CREATE TRIGGER trg_proposal_status_change
  AFTER UPDATE OF status ON observer_proposals
  FOR EACH ROW EXECUTE FUNCTION notify_proposal_status_change();

-- Auto-update updated_at on documents
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_documents_updated_at ON documents;
CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- HITL ticket reference generator function
CREATE OR REPLACE FUNCTION generate_hitl_ticket_ref()
RETURNS TEXT AS $$
DECLARE
  seq_val BIGINT;
  year_part TEXT;
BEGIN
  seq_val := nextval('hitl_ticket_seq');
  year_part := to_char(NOW(), 'YYYY');
  RETURN 'HITL-' || year_part || '-' || lpad(seq_val::text, 4, '0');
END;
$$ LANGUAGE plpgsql;
