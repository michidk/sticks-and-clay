import { expect, test } from "bun:test";
import { statusInfo, verdictInfo } from "./status";

test("maps workflow statuses and verdicts to one tone and label", () => {
  expect(statusInfo("queued")).toEqual({ tone: "queued", label: "Queued" });
  expect(statusInfo("designing").tone).toBe("running");
  expect(statusInfo("running").tone).toBe("running");
  expect(statusInfo("done")).toEqual({ tone: "done", label: "Complete" });
  expect(statusInfo("done", "approved").label).toBe("AI passed");
  expect(statusInfo("done", "limit_reached")).toEqual({
    tone: "warning",
    label: "AI found issues",
  });
  expect(statusInfo("failed").tone).toBe("failed");
  expect(statusInfo("cancelled").tone).toBe("queued");
  expect(statusInfo("review").label).toBe("Review design");
});

test("asset versions wait for the owner regardless of the AI verdict", () => {
  expect(statusInfo("done", null, false)).toEqual({ tone: "warning", label: "Needs your review" });
  expect(statusInfo("done", "approved", false)).toEqual({ tone: "warning", label: "Needs your review" });
  expect(statusInfo("done", "limit_reached", false).label).toBe("Needs your review");
  expect(statusInfo("done", "limit_reached", true)).toEqual({ tone: "done", label: "Done" });
  expect(statusInfo("running", null, false).tone).toBe("running");
});

test("the AI verdict has its own label", () => {
  expect(verdictInfo("approved")?.label).toBe("AI passed");
  expect(verdictInfo("limit_reached")?.label).toBe("AI found issues");
  expect(verdictInfo(null)).toBeNull();
});
