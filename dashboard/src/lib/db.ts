import { Pool, QueryResult, QueryResultRow } from "pg";

const DEFAULT_DB_URL =
  "postgresql://agent:agent_local_password_change_me@127.0.0.1:5433/agent_memory";

declare global {
  // eslint-disable-next-line no-var
  var __missionControlPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!global.__missionControlPool) {
    global.__missionControlPool = new Pool({
      connectionString: process.env.DATABASE_URL || DEFAULT_DB_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return global.__missionControlPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(text, params);
}

let chatTablesReady = false;

export async function ensureChatTables(): Promise<void> {
  if (chatTablesReady) return;
  await query(`
    CREATE TABLE IF NOT EXISTS chat_sessions (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      role_id TEXT NOT NULL DEFAULT 'auto',
      model TEXT NOT NULL DEFAULT 'auto',
      git_branch TEXT,
      gemini_session_id TEXT,
      status TEXT CHECK (status IN ('idle', 'running', 'completed', 'error')) DEFAULT 'idle',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS chat_messages (
      id SERIAL PRIMARY KEY,
      session_id INT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
      sender TEXT CHECK (sender IN ('user', 'assistant', 'system')) NOT NULL,
      content TEXT NOT NULL,
      model_used TEXT,
      tool_events JSONB DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_chat_messages_session ON chat_messages (session_id, created_at);
  `);
  chatTablesReady = true;
}
