import { spawnSync } from "node:child_process";

const protectedBranches = new Set(["main", "staging"]);

function git(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  return {
    code: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function line(result) {
  return result.stdout.trim();
}

export function evaluatePreflight({ branch, head, staging, ancestor, dirty, start, fetchError }) {
  if (fetchError) {
    return {
      ok: false,
      message: [
        "Preflight failed: origin/staging could not be fetched, so remote freshness is unverified.",
        "Fix the network or remote access, then run this command again.",
        "Do not start work from the cached staging tip.",
      ].join("\n"),
    };
  }
  if (!branch) {
    return {
      ok: false,
      message: [
        `Preflight failed: detached HEAD at ${head}.`,
        "Create a feature branch from the current origin/staging in a new worktree.",
        "Do not edit a detached checkout.",
      ].join("\n"),
    };
  }
  if (protectedBranches.has(branch)) {
    return {
      ok: false,
      message: [
        `Preflight failed: ${branch} is a permanent branch.`,
        "Create a feature branch from origin/staging in a new worktree and open a pull request into staging.",
        "Do not commit on main or staging.",
      ].join("\n"),
    };
  }
  if (!ancestor) {
    return {
      ok: false,
      message: [
        "Preflight failed: HEAD is stale or diverged from origin/staging.",
        `HEAD ${head}`,
        `origin/staging ${staging}`,
        "Preserve this checkout. Create a new worktree from the fetched origin/staging and port only reviewed changes.",
        "Do not reset, clean, or force-push this tree.",
      ].join("\n"),
    };
  }
  if (start && dirty) {
    return {
      ok: false,
      message: [
        "Preflight failed: this worktree is dirty at task start.",
        "Preserve these files. Create a new worktree from origin/staging on a feature branch for the new task.",
        "Do not stash, reset, or clean this checkout.",
      ].join("\n"),
    };
  }
  return {
    ok: true,
    message: dirty
      ? "Preflight passed for in-progress work. A dirty tree is allowed after the task has started. origin/staging is still an ancestor of HEAD."
      : "Preflight passed. This feature branch contains origin/staging and the worktree is clean.",
  };
}

export function runPreflight(cwd, { start = false, runGit = git } = {}) {
  const fetched = runGit(cwd, ["fetch", "origin", "staging"]);
  if (fetched.code !== 0) {
    return evaluatePreflight({ fetchError: `${fetched.stderr}${fetched.stdout}`.trim() || "fetch failed" });
  }
  const branch = runGit(cwd, ["branch", "--show-current"]);
  const head = runGit(cwd, ["rev-parse", "HEAD"]);
  const staging = runGit(cwd, ["rev-parse", "origin/staging"]);
  const ancestor = runGit(cwd, ["merge-base", "--is-ancestor", "origin/staging", "HEAD"]);
  const status = runGit(cwd, ["status", "--porcelain"]);
  if ([branch, head, staging, status].some((result) => result.code !== 0) || ancestor.code > 1) {
    return evaluatePreflight({ fetchError: "git could not read HEAD, origin/staging, or the worktree status" });
  }
  return evaluatePreflight({
    branch: line(branch),
    head: line(head),
    staging: line(staging),
    ancestor: ancestor.code === 0,
    dirty: line(status).length > 0,
    start,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const start = process.argv.includes("--start");
  const result = runPreflight(process.cwd(), { start });
  console.log(result.message);
  process.exit(result.ok ? 0 : 1);
}
