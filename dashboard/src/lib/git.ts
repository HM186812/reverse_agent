import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import fs from "node:fs/promises";

const execFileAsync = promisify(execFile);

export const REPO_ROOT = path.resolve(process.cwd(), "..");
export const ALLOWED_BRANCH_REGEX = /^(agent|shadow)\/[a-zA-Z0-9._-]+$/;

const PROTECTED_PREFIXES = ["core/", ".git/hooks/"];
const PROTECTED_FILES = new Set(["docker-compose.yml", ".env"]);

export function assertValidReviewBranch(branch: string): string {
  const decoded = decodeURIComponent(branch).trim();
  if (!ALLOWED_BRANCH_REGEX.test(decoded)) {
    throw new Error(
      `Invalid branch name "${decoded}". Must match ^(agent|shadow)/[a-zA-Z0-9._-]+$`
    );
  }
  return decoded;
}

export async function runGit(args: string[]): Promise<{ stdout: string; stderr: string }> {
  const { stdout, stderr } = await execFileAsync("git", args, {
    cwd: REPO_ROOT,
    maxBuffer: 10 * 1024 * 1024,
  });
  return { stdout, stderr };
}

export async function getBaseBranch(): Promise<string> {
  const { stdout } = await runGit(["branch", "--format=%(refname:short)"]);
  const branches = stdout
    .split(/\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (branches.includes("main")) return "main";
  if (branches.includes("master")) return "master";
  return branches[0] || "main";
}

export interface ReviewBranchSummary {
  name: string;
  kind: "agent" | "shadow";
  lastCommitHash: string;
  lastCommitSubject: string;
  lastCommitDate: string;
  changedFilesCount: number;
  touchesProtectedCore: boolean;
}

export function isProtectedPath(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/");
  if (PROTECTED_FILES.has(normalized)) return true;
  return PROTECTED_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export async function listPendingReviewBranches(): Promise<ReviewBranchSummary[]> {
  const base = await getBaseBranch();
  const { stdout } = await runGit([
    "for-each-ref",
    "--sort=-committerdate",
    "--format=%(refname:short)|%(objectname:short)|%(subject)|%(committerdate:iso8601)",
    "refs/heads/agent",
    "refs/heads/shadow",
  ]);

  const lines = stdout
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ReviewBranchSummary[] = [];

  for (const line of lines) {
    const [name, lastCommitHash, lastCommitSubject, lastCommitDate] = line.split("|");
    if (!name || !ALLOWED_BRANCH_REGEX.test(name)) continue;

    let changedFiles: string[] = [];
    try {
      const diffNames = await runGit(["diff", "--name-only", `${base}...${name}`]);
      changedFiles = diffNames.stdout
        .split(/\r?\n/)
        .map((f) => f.trim())
        .filter(Boolean);
    } catch {
      changedFiles = [];
    }

    results.push({
      name,
      kind: name.startsWith("shadow/") ? "shadow" : "agent",
      lastCommitHash: lastCommitHash || "",
      lastCommitSubject: lastCommitSubject || "",
      lastCommitDate: lastCommitDate || "",
      changedFilesCount: changedFiles.length,
      touchesProtectedCore: changedFiles.some(isProtectedPath),
    });
  }

  return results;
}

export interface BranchDiffDetails {
  branch: string;
  baseBranch: string;
  diff: string;
  changedFiles: string[];
  protectedFilesTouched: string[];
  specMarkdown: string | null;
}

export async function getBranchDiffDetails(rawBranch: string): Promise<BranchDiffDetails> {
  const branch = assertValidReviewBranch(rawBranch);
  const baseBranch = await getBaseBranch();

  const [diffRes, filesRes] = await Promise.all([
    runGit(["diff", `${baseBranch}...${branch}`]),
    runGit(["diff", "--name-only", `${baseBranch}...${branch}`]),
  ]);

  const changedFiles = filesRes.stdout
    .split(/\r?\n/)
    .map((f) => f.trim())
    .filter(Boolean);

  const protectedFilesTouched = changedFiles.filter(isProtectedPath);

  let specMarkdown: string | null = null;
  try {
    const specFromBranch = await runGit(["show", `${branch}:docs/spec.md`]);
    specMarkdown = specFromBranch.stdout;
  } catch {
    try {
      specMarkdown = await fs.readFile(path.join(REPO_ROOT, "docs", "spec.md"), "utf-8");
    } catch {
      try {
        specMarkdown = await fs.readFile(
          path.join(REPO_ROOT, "docs", "templates", "spec.md"),
          "utf-8"
        );
      } catch {
        specMarkdown = null;
      }
    }
  }

  return {
    branch,
    baseBranch,
    diff: diffRes.stdout,
    changedFiles,
    protectedFilesTouched,
    specMarkdown,
  };
}

export interface VerifyResult {
  passed: boolean;
  output: string;
  runner: "docker-sandbox" | "local-bash";
}

export async function runCoreVerifier(): Promise<VerifyResult> {
  try {
    const { stdout, stderr } = await execFileAsync(
      "docker",
      ["exec", "agent_sandbox", "bash", "core/verify.sh"],
      { cwd: REPO_ROOT, timeout: 60_000 }
    );
    return {
      passed: true,
      output: [stdout, stderr].filter(Boolean).join("\n"),
      runner: "docker-sandbox",
    };
  } catch (dockerErr: unknown) {
    const errObj = dockerErr as { stdout?: string; stderr?: string; message?: string; code?: string | number };
    const combined = [errObj.stdout, errObj.stderr, errObj.message].filter(Boolean).join("\n");

    // If docker itself ran and verify.sh failed (non-zero exit with verifier output), return failure directly
    if (combined.includes("[Immutable Core]") || combined.includes("FAIL:")) {
      return {
        passed: false,
        output: combined,
        runner: "docker-sandbox",
      };
    }

    // Fallback to local bash (Linux/macOS or Git Bash)
    try {
      const { stdout, stderr } = await execFileAsync("bash", ["core/verify.sh"], {
        cwd: REPO_ROOT,
        timeout: 60_000,
      });
      return {
        passed: true,
        output: [stdout, stderr].filter(Boolean).join("\n"),
        runner: "local-bash",
      };
    } catch (bashErr: unknown) {
      const bErr = bashErr as { stdout?: string; stderr?: string; message?: string };
      return {
        passed: false,
        output: [bErr.stdout, bErr.stderr, bErr.message].filter(Boolean).join("\n"),
        runner: "local-bash",
      };
    }
  }
}

export async function approveAndMergeBranch(rawBranch: string): Promise<{
  branch: string;
  baseBranch: string;
  verify: VerifyResult;
  mergeOutput: string;
}> {
  const branch = assertValidReviewBranch(rawBranch);
  const baseBranch = await getBaseBranch();

  // Check if branch touches protected core paths
  const diffDetails = await getBranchDiffDetails(branch);
  if (diffDetails.protectedFilesTouched.length > 0) {
    throw new Error(
      `Blocked: Branch modifies protected Immutable Core files: ${diffDetails.protectedFilesTouched.join(", ")}`
    );
  }

  // Server-side Gatekeeper: always re-run core/verify.sh before merging
  const verify = await runCoreVerifier();
  if (!verify.passed) {
    throw new Error(`Verifier Gate failed:\n${verify.output}`);
  }

  await runGit(["checkout", baseBranch]);
  const mergeRes = await runGit([
    "merge",
    "--no-ff",
    branch,
    "-m",
    `chore(review): approve and merge ${branch}`,
  ]);

  return {
    branch,
    baseBranch,
    verify,
    mergeOutput: [mergeRes.stdout, mergeRes.stderr].filter(Boolean).join("\n"),
  };
}

export async function rejectOrRollbackBranch(
  rawBranch: string,
  options: { feedback?: string; rollback?: boolean }
): Promise<{ action: "feedback" | "rollback"; branch: string; detail: string }> {
  const branch = assertValidReviewBranch(rawBranch);

  if (options.rollback) {
    const baseBranch = await getBaseBranch();
    await runGit(["checkout", baseBranch]);
    const delRes = await runGit(["branch", "-D", branch]);
    return {
      action: "rollback",
      branch,
      detail: [delRes.stdout, delRes.stderr].filter(Boolean).join("\n") || `Deleted ${branch}`,
    };
  }

  const feedbackText = (options.feedback || "").trim();
  if (!feedbackText) {
    throw new Error("Feedback comment is required when requesting changes.");
  }

  const feedbackPath = path.join(REPO_ROOT, "docs", "review-feedback.md");
  const entry = `\n## Review Feedback — \`${branch}\` (${new Date().toISOString()})\n\n${feedbackText}\n`;
  await fs.mkdir(path.dirname(feedbackPath), { recursive: true });
  await fs.appendFile(feedbackPath, entry, "utf-8");

  return {
    action: "feedback",
    branch,
    detail: `Saved feedback to docs/review-feedback.md`,
  };
}

export function slugifyBranchSuffix(text: string): string {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const stamp = Date.now().toString(36).slice(-5);
  return ascii ? `${ascii}-${stamp}` : `task-${stamp}`;
}

export async function createOrSwitchReviewBranch(
  kind: "agent" | "shadow",
  hint: string
): Promise<string> {
  const branchName = `${kind}/${slugifyBranchSuffix(hint)}`;
  assertValidReviewBranch(branchName);

  const baseBranch = await getBaseBranch();
  const { stdout } = await runGit(["branch", "--list", branchName]);
  if (stdout.trim()) {
    await runGit(["checkout", branchName]);
    return branchName;
  }

  await runGit(["checkout", "-b", branchName, baseBranch]);
  return branchName;
}
