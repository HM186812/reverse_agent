import fs from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";
import { query } from "./db";
import { REPO_ROOT } from "./git";

export interface RoleYaml {
  role_id: string;
  domain: string;
  mission: string;
  model_tier: string;
  allowed_tools: string[];
  quality_gates: string[];
  anti_patterns?: string[];
}

export interface RoleRegistryRow {
  role_id: string;
  domain: string;
  yaml_path: string;
  created_by: string;
  total_runs: number;
  passed_runs: number;
  status: "shadow" | "active" | "deprecated";
  updated_at: string;
}

export interface MergedRole extends RoleYaml {
  fileName: string;
  yamlPath: string;
  rawYaml: string;
  status: "shadow" | "active" | "deprecated";
  created_by: string;
  total_runs: number;
  passed_runs: number;
  success_rate: number | null;
  updated_at: string | null;
}

export async function loadAllRoles(): Promise<MergedRole[]> {
  const rolesDir = path.join(REPO_ROOT, ".agents", "roles");
  let entries: string[] = [];
  try {
    const files = await fs.readdir(rolesDir);
    entries = files.filter((f) => f.endsWith(".yaml") || f.endsWith(".yml")).sort();
  } catch {
    entries = [];
  }

  const dbMap = new Map<string, RoleRegistryRow>();
  try {
    const res = await query<RoleRegistryRow>(
      `SELECT role_id, domain, yaml_path, created_by, total_runs, passed_runs, status, updated_at
       FROM role_registry`
    );
    for (const row of res.rows) {
      dbMap.set(row.role_id, row);
    }
  } catch {
    // Allow dashboard to render YAML roles even if DB is temporarily offline
  }

  const merged: MergedRole[] = [];

  for (const fileName of entries) {
    const fullPath = path.join(rolesDir, fileName);
    const rawYaml = await fs.readFile(fullPath, "utf-8");
    const parsed = yaml.load(rawYaml) as Partial<RoleYaml> | null;
    if (!parsed || !parsed.role_id) continue;

    const dbRow = dbMap.get(parsed.role_id);
    const totalRuns = dbRow?.total_runs ?? 0;
    const passedRuns = dbRow?.passed_runs ?? 0;
    const successRate =
      totalRuns > 0 ? Math.round((passedRuns / totalRuns) * 1000) / 10 : null;

    merged.push({
      role_id: parsed.role_id,
      domain: parsed.domain || "general",
      mission: parsed.mission || "",
      model_tier: parsed.model_tier || "standard",
      allowed_tools: Array.isArray(parsed.allowed_tools) ? parsed.allowed_tools : [],
      quality_gates: Array.isArray(parsed.quality_gates) ? parsed.quality_gates : [],
      anti_patterns: Array.isArray(parsed.anti_patterns) ? parsed.anti_patterns : [],
      fileName,
      yamlPath: `.agents/roles/${fileName}`,
      rawYaml,
      status: dbRow?.status || "active",
      created_by: dbRow?.created_by || "human",
      total_runs: totalRuns,
      passed_runs: passedRuns,
      success_rate: successRate,
      updated_at: dbRow?.updated_at || null,
    });
  }

  return merged;
}
