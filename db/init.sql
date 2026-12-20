CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS episodic_memory (
    id SERIAL PRIMARY KEY,
    project_name TEXT NOT NULL,
    domain TEXT NOT NULL,
    task_summary TEXT NOT NULL,
    root_cause TEXT,
    resolution TEXT NOT NULL,
    outcome TEXT CHECK (outcome IN ('pass', 'fail', 'partial')) NOT NULL,
    embedding vector(768),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS playbooks (
    id SERIAL PRIMARY KEY,
    domain TEXT NOT NULL,
    rule_type TEXT CHECK (rule_type IN ('do', 'dont', 'checklist')) NOT NULL,
    title TEXT NOT NULL,
    rule_body TEXT NOT NULL,
    confidence NUMERIC(3,2) DEFAULT 0.80,
    active BOOLEAN DEFAULT TRUE,
    embedding vector(768),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_registry (
    role_id TEXT PRIMARY KEY,
    domain TEXT NOT NULL,
    yaml_path TEXT NOT NULL,
    created_by TEXT DEFAULT 'human',
    total_runs INT DEFAULT 0,
    passed_runs INT DEFAULT 0,
    status TEXT CHECK (status IN ('shadow', 'active', 'deprecated')) DEFAULT 'active',
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS eval_runs (
    id SERIAL PRIMARY KEY,
    target_type TEXT CHECK (target_type IN ('role', 'skill', 'tool', 'code')) NOT NULL,
    target_name TEXT NOT NULL,
    git_branch TEXT NOT NULL,
    passed BOOLEAN NOT NULL,
    log_summary TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_episodic_domain ON episodic_memory (domain);
CREATE INDEX IF NOT EXISTS idx_playbooks_domain_active ON playbooks (domain, active);
