import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { link, lstat, readdir, rename, rm, stat, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve, sep } from "node:path";
import { sql } from "../db/client";
import { DATA, getStorage } from "./storage.server";
import { localStorage } from "./storage/index.server";
import { writeVersionSourceBundle } from "./source-bundle.server";

/**
 * Removes regenerable and superseded files from local storage:
 * - model iteration/photography workspaces of done or cancelled jobs (archived in versions/ and photographs/),
 *   keeping any file a database row still names;
 * - interrupted archive temporaries;
 * - stored version source bundles that rebuild byte-identically on request;
 * - duplicate bytes inside the immutable versions/ and photographs/ archives (hard-linked).
 * Failed jobs keep their workspaces because a retry resumes in them.
 */
export type PruneReport = {
  apply: boolean;
  workspaces: number;
  temporaries: number;
  bundles: number;
  linked: number;
  freedBytes: number;
};

const DAY = 24 * 60 * 60 * 1000;
const WORKSPACE = /^(iteration|photography)-[0-9]+$/;
const KEY = /models\/[A-Za-z0-9._/-]+/g;

async function entries(directory: string) {
  return readdir(directory, { withFileTypes: true }).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
}

async function files(directory: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await entries(directory)) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await files(path)));
    else if (entry.isFile()) found.push(path);
  }
  return found;
}

/** Bytes a delete releases: shared (hard-linked) files free nothing until their last link goes. */
async function releasable(paths: string[]) {
  let total = 0;
  for (const path of paths) {
    const info = await lstat(path);
    if (info.nlink === 1) total += info.size;
  }
  return total;
}

async function sha256(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

/** Storage keys under models/ named anywhere in the database, except the agent event log. */
async function referencedModelKeys() {
  const keys = new Set<string>();
  const tables = await sql<{ name: string }[]>`
    select table_name as name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' and table_name <> 'agent_events'`;
  for (const { name } of tables)
    await sql
      .unsafe(`select t::text as row from "${name.replaceAll('"', '""')}" t`)
      .cursor(200, (rows) => {
        for (const { row } of rows)
          for (const key of row.match(KEY) ?? []) keys.add(key);
      });
  return keys;
}

async function finishedAttempts() {
  const rows = await sql<{ attempt: string; status: string }[]>`
    select coalesce(checkpoint->>'workspace', id) as attempt, status from jobs where kind = 'model'`;
  const statuses = new Map<string, string[]>();
  for (const { attempt, status } of rows)
    statuses.set(attempt, [...(statuses.get(attempt) ?? []), status]);
  return new Set(
    [...statuses]
      .filter(([, list]) => list.every((s) => s === "done" || s === "cancelled"))
      .map(([attempt]) => attempt),
  );
}

async function pruneWorkspaces(report: PruneReport, root: string, cutoff: number) {
  const finished = await finishedAttempts();
  const referenced = await referencedModelKeys();
  const models = resolve(root, "models");
  for (const version of await entries(models)) {
    if (!version.isDirectory()) continue;
    for (const attempt of await entries(join(models, version.name))) {
      if (!attempt.isDirectory() || !finished.has(attempt.name)) continue;
      const attemptPath = join(models, version.name, attempt.name);
      for (const workspace of await entries(attemptPath)) {
        if (!workspace.isDirectory() || !WORKSPACE.test(workspace.name)) continue;
        const path = join(attemptPath, workspace.name);
        if ((await stat(path)).mtimeMs > cutoff) continue;
        const all = await files(path);
        const doomed = all.filter(
          (file) => !referenced.has(relative(root, file).split(sep).join("/")),
        );
        if (!doomed.length) continue;
        report.workspaces++;
        report.freedBytes += await releasable(doomed);
        if (!report.apply) continue;
        if (doomed.length === all.length) await rm(path, { recursive: true, force: true });
        else for (const file of doomed) await unlink(file);
      }
    }
  }
}

async function pruneTemporaries(report: PruneReport, root: string, cutoff: number) {
  for (const folder of ["versions", "photographs"])
    for (const entry of await entries(resolve(root, folder))) {
      if (!entry.name.startsWith(".")) continue;
      const path = resolve(root, folder, entry.name);
      if ((await lstat(path)).mtimeMs > cutoff) continue;
      report.temporaries++;
      report.freedBytes += await releasable(entry.isDirectory() ? await files(path) : [path]);
      if (report.apply) await rm(path, { recursive: true, force: true });
    }
}

async function pruneBundles(report: PruneReport, root: string) {
  for (const version of await entries(resolve(root, "versions"))) {
    if (!version.isDirectory() || version.name.startsWith(".")) continue;
    const directory = resolve(root, "versions", version.name);
    const stored = join(directory, "source-bundle.zip");
    if (!(await lstat(stored).then(() => true, () => false))) continue;
    // Delete only when the on-demand rebuild reproduces the stored bytes exactly.
    const rebuilt = resolve(tmpdir(), `bundle-check-${randomUUID()}.zip`);
    try {
      await writeVersionSourceBundle(directory, rebuilt);
      if ((await sha256(rebuilt)) !== (await sha256(stored))) continue;
    } catch {
      continue;
    } finally {
      await rm(rebuilt, { force: true });
    }
    report.bundles++;
    report.freedBytes += await releasable([stored]);
    if (report.apply) await unlink(stored);
  }
}

/** Hard-links identical archive files; archives are immutable once renamed into place. */
async function linkDuplicates(report: PruneReport, root: string) {
  const bySize = new Map<number, string[]>();
  for (const folder of ["versions", "photographs"])
    for (const entry of await entries(resolve(root, folder))) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      for (const file of await files(resolve(root, folder, entry.name))) {
        if (file.endsWith(".tmp")) continue; // still being written
        const { size } = await lstat(file);
        if (size < 64 * 1024) continue;
        bySize.set(size, [...(bySize.get(size) ?? []), file]);
      }
    }
  for (const [size, candidates] of bySize) {
    if (candidates.length < 2) continue;
    const first = new Map<string, { path: string; ino: number }>();
    for (const path of candidates) {
      const { ino } = await lstat(path);
      const digest = await sha256(path);
      const original = first.get(digest);
      if (!original) {
        first.set(digest, { path, ino });
        continue;
      }
      if (original.ino === ino) continue;
      report.linked++;
      if ((await lstat(path)).nlink === 1) report.freedBytes += size;
      if (!report.apply) continue;
      const temporary = `${path}.link-${randomUUID()}`;
      await link(original.path, temporary);
      await rename(temporary, path);
    }
  }
}

export async function pruneStorage({ apply = false, now = Date.now(), root = DATA } = {}) {
  const report: PruneReport = { apply, workspaces: 0, temporaries: 0, bundles: 0, linked: 0, freedBytes: 0 };
  await pruneWorkspaces(report, root, now - DAY);
  await pruneTemporaries(report, root, now - DAY);
  // Remote storage serves the uploaded bundle; only local storage rebuilds it on request.
  if (getStorage() === localStorage) await pruneBundles(report, root);
  await linkDuplicates(report, root);
  return report;
}
