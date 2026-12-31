import { expect, test } from "bun:test";
import { queueJobView } from "./queue-view";

const job = (kind: string, status = "failed", targetId = "v1") =>
  ({ id: "j1", kind, status, targetId, checkpoint: {}, createdAt: new Date(), startedAt: null, finishedAt: null, error: "Error: boom" }) as any;
const asset = { id: "v1", name: "Sprite", batchId: "b1", projectId: "p1", phase: "Failed", progress: 0, status: "failed" };
const project = { id: "p1", name: "Pixels", phase: "", progress: 0, status: "ready", assetType: "pixel" as const };

test("names builds by asset type without repeating the asset name", () => {
  const view = queueJobView(job("model"), [asset], [], [project]);
  expect(view.label).toBe("Pixel art build");
  expect(view.assetName).toBe("Sprite");
  expect(view.name).toBe("Pixel art build · Sprite");
});

test("offers the matching resume endpoint for each failed job kind", () => {
  expect(queueJobView(job("model"), [asset], [], [project]).resumePath).toBe("models/v1/retry");
  expect(queueJobView(job("model"), [{ ...asset, status: "done" }], [], [project]).resumePath).toBeUndefined();
  expect(queueJobView(job("project-photo", "failed", "p1"), [], [], [project]).resumePath).toBe("queue/j1/resume");
  expect(queueJobView(job("plan", "failed", "b1"), [], [{ id: "b1", projectId: "p1" }], [project]).resumePath).toBe("batches/b1/resume");
  expect(queueJobView(job("design", "failed", "p1"), [], [], [{ ...project, status: "failed" }]).resumePath).toBe("projects/p1/retry-design");
  expect(queueJobView(job("project-photo", "done", "p1"), [], [], [project]).resumePath).toBeUndefined();
});
