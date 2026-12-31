import type { BoardStage } from "@/lib/board";

/** What an asset stage means, shown above its list. */
export const stageMeanings: Record<Exclude<BoardStage, "ready">, string> = {
  idea: "Briefs that have not started. Mark one ready when its brief is final; starting queues paid generation.",
  progress: "Queued, running, waiting for your visual target approval, or stopped and needing recovery.",
  review: "The latest version finished. Accept it, or request changes.",
  done: "You accepted these versions. They are what Export includes by default.",
};
