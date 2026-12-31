import { LoaderCircle } from "lucide-react";
import { Badge } from "./ui/badge";
import { Progress as ProgressBar } from "./ui/progress";

export type Tone = "done" | "running" | "failed" | "warning" | "queued";

const terminal = new Set(["done", "completed", "ready", "failed", "cancelled"]);

/**
 * One mapping from workflow status (plus optional verdict) to colour and label.
 * Pass `accepted` for an asset version whose owner decision is known: a finished
 * version then reads as waiting for the owner (Review stage) or Done (accepted),
 * and the AI reviewer's verdict moves to its own `VerdictBadge` so the two never blur.
 * Only labels change; persisted status values stay as they are.
 */
export function statusInfo(status: string, verdict?: string | null, accepted?: boolean) {
  if (status === "done" && accepted === true)
    return { tone: "done" as Tone, label: "Done" };
  if (status === "done" && accepted === false)
    return { tone: "warning" as Tone, label: "Needs your review" };
  if (verdict === "limit_reached" && status === "done")
    return { tone: "warning" as Tone, label: "AI found issues" };
  if (verdict === "approved" && status === "done")
    return { tone: "done" as Tone, label: "AI passed" };
  if (status === "failed") return { tone: "failed" as Tone, label: "Failed" };
  if (status === "cancelled")
    return { tone: "queued" as Tone, label: "Cancelled" };
  if (["waiting", "awaiting_approval"].includes(status))
    return { tone: "warning" as Tone, label: "Awaiting your approval" };
  if (status === "review")
    return { tone: "warning" as Tone, label: "Review design" };
  if (status === "queued") return { tone: "queued" as Tone, label: "Queued" };
  if (status === "done") return { tone: "done" as Tone, label: "Complete" };
  const label = status.replaceAll("_", " ");
  return {
    tone: (terminal.has(status) ? "done" : "running") as Tone,
    label: label[0].toUpperCase() + label.slice(1),
  };
}

/** The AI reviewer's verdict on a finished version, kept apart from the owner's decision. */
export function verdictInfo(verdict?: string | null) {
  if (verdict === "approved") return { tone: "done" as Tone, label: "AI passed" };
  if (verdict === "limit_reached") return { tone: "warning" as Tone, label: "AI found issues" };
  return null;
}

export function VerdictBadge({ verdict }: { verdict?: string | null }) {
  const info = verdictInfo(verdict);
  return info ? <span className={`verdict-note ${info.tone}`}>{info.label}</span> : null;
}

export function StatusBadge({
  status,
  verdict,
  accepted,
  tone,
  children,
  className = "",
}: {
  status?: string;
  verdict?: string | null;
  /** Whether the owner accepted this asset version; see `statusInfo`. */
  accepted?: boolean;
  tone?: Tone;
  children?: React.ReactNode;
  className?: string;
}) {
  const info = status ? statusInfo(status, verdict, accepted) : undefined;
  const resolvedTone = tone || info?.tone || "queued";
  return (
    <Badge
      variant="secondary"
      className={`badge ${resolvedTone} ${className}`.trim()}
    >
      {resolvedTone === "running" && (
        <LoaderCircle size={11} className="spin" aria-hidden="true" />
      )}
      {children ?? info?.label}
    </Badge>
  );
}

export function Progress({
  value,
  label,
  status,
}: {
  value: number;
  label: string;
  status?: string;
}) {
  const tone = status ? statusInfo(status).tone : "running";
  return (
    <div className="progress-wrap" data-tone={tone}>
      <div className="progress-label">
        <span>
          {tone === "running" && (
            <LoaderCircle size={12} className="spin" aria-hidden="true" />
          )}
          {label}
        </span>
        <span>{Math.round(value)}%</span>
      </div>
      <ProgressBar
        aria-label={label}
        value={Math.min(100, Math.max(0, value))}
        className="h-1.5"
      />
    </div>
  );
}
