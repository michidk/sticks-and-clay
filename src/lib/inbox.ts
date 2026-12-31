import { boardColumns } from "./board";
import type { BoardProject, BoardVersion } from "./board-data";

type Batch = BoardProject["batches"][number];
export type InboxItem =
  | { kind: "design"; entry: BoardProject }
  | { kind: "version"; entry: BoardProject; version: BoardVersion; root: BoardVersion; versions: number }
  | { kind: "batch"; entry: BoardProject; batch: Batch; owed: number };

/**
 * What needs the owner across every project, in three lists:
 * Decide (designs, visual targets and finished versions waiting for a decision),
 * Fix (stopped work that needs recovery) and Running (work the owner only watches).
 */
export function inboxGroups(projects: BoardProject[]) {
  const decide: InboxItem[] = [];
  const fix: InboxItem[] = [];
  const running: InboxItem[] = [];
  for (const entry of projects) {
    if (entry.project.archivedAt) continue;
    if (entry.project.status === "review") decide.push({ kind: "design", entry });
    // Assets returned to Ideas keep their versions but are no longer in the collection.
    const ideaIds = new Set(entry.assets?.filter((asset) => asset.inIdea).map((asset) => asset.id));
    const versions = entry.models.filter((version) => !version.assetId || !ideaIds.has(version.assetId));
    const columns = boardColumns([], versions, entry.batches);
    for (const card of columns.review) decide.push({ kind: "version", entry, version: card.asset, root: card.root, versions: card.attempts });
    for (const card of columns.progress) {
      if (card.kind === "pending") {
        (card.batch.status === "failed" ? fix : running).push({ kind: "batch", entry, batch: card.batch, owed: card.owed });
        continue;
      }
      const item = { kind: "version" as const, entry, version: card.asset, root: card.root, versions: card.attempts };
      if (card.asset.status === "awaiting_approval") decide.push(item);
      else if (["failed", "cancelled"].includes(card.asset.status)) fix.push(item);
      else running.push(item);
    }
  }
  return { decide, fix, running };
}

/** Finished versions the owner can accept in one step: no pending visual target, nothing running. */
export const acceptable = (items: InboxItem[]) =>
  items.flatMap((item) => (item.kind === "version" && item.version.status === "done" && !item.version.acceptedAt ? [item] : []));

/** Stopped versions and batches that Resume can restart. */
export const resumable = (items: InboxItem[]) =>
  items.filter((item) => item.kind === "batch" || (item.kind === "version" && item.version.status === "failed"));
