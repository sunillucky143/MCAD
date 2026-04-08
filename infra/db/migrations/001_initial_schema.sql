-- MCP-CAD Initial Schema — Doc 01 Section 5.3
-- Run against PostgreSQL 15+

-- Users and auth
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'Designer'
        CHECK (role IN ('Viewer', 'Designer', 'Engineer', 'Admin', 'AIAgent')),
    org_id VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) UNIQUE NOT NULL,
    permissions JSONB NOT NULL DEFAULT '[]'
);

-- Documents
CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(500) NOT NULL,
    owner_id UUID NOT NULL REFERENCES users(id),
    format VARCHAR(50) NOT NULL DEFAULT 'mcpcad',
    pdm_repo_path VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- PDM Revisions
CREATE TABLE IF NOT EXISTS revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    rev_label VARCHAR(50) NOT NULL,
    commit_sha VARCHAR(40),
    author_id UUID NOT NULL REFERENCES users(id),
    author_type VARCHAR(10) NOT NULL DEFAULT 'human'
        CHECK (author_type IN ('human', 'ai')),
    change_description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'WIP'
        CHECK (status IN ('WIP', 'InReview', 'Released', 'Obsolete')),
    approver_ids UUID[] DEFAULT '{}',
    released_at TIMESTAMPTZ,
    eco_id UUID,
    dkd_snapshot_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Parts
CREATE TABLE IF NOT EXISTS parts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    part_number VARCHAR(100) UNIQUE,
    name VARCHAR(500) NOT NULL,
    material VARCHAR(255),
    unit_cost DECIMAL(12, 4),
    supplier_id VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- BOM Items
CREATE TABLE IF NOT EXISTS bom_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assembly_id UUID NOT NULL REFERENCES documents(id),
    part_id UUID NOT NULL REFERENCES parts(id),
    quantity INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL DEFAULT 0,
    revision_id UUID REFERENCES revisions(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ECO (Engineering Change Orders)
CREATE TABLE IF NOT EXISTS eco_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id),
    description TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Draft'
        CHECK (status IN ('Draft', 'InReview', 'Approved', 'Rejected', 'Implemented')),
    approver_ids UUID[] DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- DKD Store (Design Knowledge Documents)
CREATE TABLE IF NOT EXISTS dkd_store (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    revision_id UUID REFERENCES revisions(id),
    dkd_json JSONB NOT NULL,
    confidence_scores JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- MCP Audit Log
CREATE TABLE IF NOT EXISTS mcp_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID,
    tool_name VARCHAR(255) NOT NULL,
    params JSONB NOT NULL DEFAULT '{}',
    caller_type VARCHAR(10) NOT NULL CHECK (caller_type IN ('human', 'ai')),
    caller_id UUID,
    result JSONB,
    duration_ms INTEGER,
    ts TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Simulation Jobs
CREATE TABLE IF NOT EXISTS sim_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id),
    solver VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Queued'
        CHECK (status IN ('Queued', 'Running', 'Completed', 'Failed', 'Cancelled')),
    params JSONB NOT NULL DEFAULT '{}',
    result_url VARCHAR(1000),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Workbench State
CREATE TABLE IF NOT EXISTS workbench_state (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    workbench_id VARCHAR(50) NOT NULL,
    state_json JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(document_id, workbench_id)
);

-- Feature DAG persistence
CREATE TABLE IF NOT EXISTS feature_dag (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    dag_json JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(document_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);
CREATE INDEX IF NOT EXISTS idx_revisions_document ON revisions(document_id);
CREATE INDEX IF NOT EXISTS idx_revisions_status ON revisions(status);
CREATE INDEX IF NOT EXISTS idx_bom_items_assembly ON bom_items(assembly_id);
CREATE INDEX IF NOT EXISTS idx_mcp_audit_log_ts ON mcp_audit_log(ts);
CREATE INDEX IF NOT EXISTS idx_mcp_audit_log_tool ON mcp_audit_log(tool_name);
CREATE INDEX IF NOT EXISTS idx_mcp_audit_log_document ON mcp_audit_log(document_id);
CREATE INDEX IF NOT EXISTS idx_sim_jobs_document ON sim_jobs(document_id);
CREATE INDEX IF NOT EXISTS idx_sim_jobs_status ON sim_jobs(status);
CREATE INDEX IF NOT EXISTS idx_dkd_store_document ON dkd_store(document_id);

-- Insert default roles
INSERT INTO roles (name, permissions) VALUES
    ('Viewer', '["read"]'),
    ('Designer', '["read", "write", "sketch", "feature", "export"]'),
    ('Engineer', '["read", "write", "sketch", "feature", "export", "simulate", "pdm"]'),
    ('Admin', '["read", "write", "sketch", "feature", "export", "simulate", "pdm", "admin"]'),
    ('AIAgent', '["read", "write", "sketch", "feature", "export", "simulate"]')
ON CONFLICT (name) DO NOTHING;
