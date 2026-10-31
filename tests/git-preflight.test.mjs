import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { evaluatePreflight, runPreflight } from "../scripts/git-preflight.mjs";

test("task start fails when the worktree is dirty", () => {
  const result = evaluatePreflight({
    branch: "feat/example",
    head: "abc",
    staging: "abc",
    ancestor: true,
    dirty: true,
    start: true,
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /dirty at task start/);
  assert.match(result.message, /Do not stash, reset, or clean/);
});

test("in-progress work may be dirty", () => {
  const result = evaluatePreflight({
    branch: "feat/example",
    head: "abc",
    staging: "abc",
    ancestor: true,
    dirty: true,
    start: false,
  });
  assert.equal(result.ok, true);
  assert.match(result.message, /in-progress work/);
});

test("main and staging are rejected", () => {
  for (const branch of ["main", "staging"]) {
    const result = evaluatePreflight({ branch, head: "abc", staging: "abc", ancestor: true, dirty: false, start: true });
    assert.equal(result.ok, false);
    assert.match(result.message, /permanent branch/);
  }
});

test("a stale or divergent branch is rejected", () => {
  const result = evaluatePreflight({
    branch: "feat/old",
    head: "111",
    staging: "222",
    ancestor: false,
    dirty: false,
    start: true,
  });
  assert.equal(result.ok, false);
  assert.match(result.message, /stale or diverged/);
  assert.match(result.message, /222/);
});

test("an unverified remote fails closed", () => {
  const result = evaluatePreflight({ fetchError: "network down" });
  assert.equal(result.ok, false);
  assert.match(result.message, /freshness is unverified/);
});

test("the preflight script only reads git state and fetches", () => {
  const source = readFileSync(new URL("../scripts/git-preflight.mjs", import.meta.url), "utf8");
  const commands = [...source.matchAll(/runGit\([^)]*\[([^\]]+)\]/g)].map((match) => match[1]);
  assert.deepEqual(commands, [
    '"fetch", "origin", "staging"',
    '"branch", "--show-current"',
    '"rev-parse", "HEAD"',
    '"rev-parse", "origin/staging"',
    '"merge-base", "--is-ancestor", "origin/staging", "HEAD"',
    '"status", "--porcelain"',
  ]);
});

function git(cwd, args) {
  execFileSync("git", args, { cwd, stdio: "ignore" });
}

function repo() {
  const root = mkdtempSync(join(tmpdir(), "sit-preflight-"));
  const origin = join(root, "origin.git");
  const work = join(root, "work");
  execFileSync("git", ["init", "--bare", "-b", "staging", origin], { stdio: "ignore" });
  execFileSync("git", ["init", "-b", "staging", work], { stdio: "ignore" });
  git(work, ["config", "user.email", "preflight@example.com"]);
  git(work, ["config", "user.name", "preflight"]);
  writeFileSync(join(work, "README.md"), "base\n");
  git(work, ["add", "README.md"]);
  git(work, ["commit", "-m", "base"]);
  git(work, ["remote", "add", "origin", origin]);
  git(work, ["push", "origin", "staging"]);
  git(work, ["checkout", "-b", "feat/example"]);
  return work;
}

test("a clean feature branch passes task start against a local origin", () => {
  const work = repo();
  const result = runPreflight(work, { start: true });
  assert.equal(result.ok, true, result.message);
});

test("fetch failure fails closed", () => {
  const work = repo();
  git(work, ["remote", "set-url", "origin", join(work, "missing.git")]);
  const result = runPreflight(work, { start: true });
  assert.equal(result.ok, false);
  assert.match(result.message, /freshness is unverified/);
});

test("a branch that does not contain origin/staging fails", () => {
  const work = repo();
  git(work, ["checkout", "staging"]);
  writeFileSync(join(work, "README.md"), "moved\n");
  git(work, ["commit", "-am", "staging moved"]);
  git(work, ["push", "origin", "staging"]);
  git(work, ["checkout", "feat/example"]);
  const result = runPreflight(work, { start: true });
  assert.equal(result.ok, false);
  assert.match(result.message, /stale or diverged/);
});
