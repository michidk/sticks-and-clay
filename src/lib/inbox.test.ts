import { expect, test } from "bun:test";
import { acceptable, inboxGroups, resumable } from "./inbox";
import type { BoardProject } from "./board-data";

const version = (id: string, status: string, extra: Record<string, unknown> = {}) => ({
  id, assetId: id, batchId: "b1", name: id, prompt: "", parentModelId: null, branchKind: null,
  status, verdict: null, visualTarget: null, artifacts: null, createdAt: "2026-12-01T00:00:00Z", acceptedAt: null, ...extra,
});
const project = (overrides: Partial<BoardProject> = {}): BoardProject => ({
  project: { id: "p1", name: "Kit", assetType: "model", designVersion: 1, status: "ready", archivedAt: null },
  ideas: [], assets: [], runs: [],
  batches: [{ id: "b1", status: "done", count: 5, prompt: "" }],
  models: [
    version("review", "done"),
    version("accepted", "done", { acceptedAt: "2026-12-02T00:00:00Z" }),
    version("target", "awaiting_approval", { visualTarget: "t.png" }),
    version("failed", "failed"),
    version("building", "building"),
  ] as BoardProject["models"],
  ...overrides,
});

test("sorts work into decide, fix and running", () => {
  const { decide, fix, running } = inboxGroups([project()]);
  const ids = (items: ReturnType<typeof inboxGroups>["decide"]) => items.map((item) => item.kind === "version" ? item.version.id : item.kind);
  expect(ids(decide).sort()).toEqual(["review", "target"]);
  expect(ids(fix)).toEqual(["failed"]);
  expect(ids(running)).toEqual(["building"]);
  expect(acceptable(decide).map((item) => item.version.id)).toEqual(["review"]);
  expect(resumable(fix)).toHaveLength(1);
});

test("a design waiting for approval is a decision; archived projects are skipped", () => {
  expect(inboxGroups([project({ project: { ...project().project, status: "review" }, models: [] })]).decide[0].kind).toBe("design");
  expect(inboxGroups([project({ project: { ...project().project, archivedAt: "2026-12-01" } })]).decide).toEqual([]);
});

test("a failed batch that still owes assets needs fixing", () => {
  const { fix } = inboxGroups([project({ models: [], batches: [{ id: "b1", status: "failed", count: 2, prompt: "Crates" }] })]);
  expect(fix).toEqual([expect.objectContaining({ kind: "batch", owed: 2 })]);
});
