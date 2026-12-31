import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress, StatusBadge } from "@/components/status";
import { Link } from "@tanstack/react-router";
import { queueKindLabel } from "@/lib/queue-view";
import { describeError } from "@/lib/error-message";
import {
  Box,
  Camera,
  Clapperboard,
  ListChecks,
  RotateCcw,
  Square,
  X,
} from "lucide-react";

export type QueueJob = {
  id: string;
  kind: string;
  status: string;
  createdAt: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  error?: string | null;
  name: string;
  /** The asset this job works on, when it has one. */
  assetName?: string;
  /** Readable job type, e.g. "Pixel art build". */
  label?: string;
  /** Endpoint that resumes this failed job, when it can be resumed. */
  resumePath?: string;
  projectId?: string;
  modelId?: string;
  projectName?: string;
  phase?: string;
  progress?: number;
  canCancel?: boolean;
};

const kindIcons: Record<string, typeof Box> = {
  "design-mockups": Camera,
  model: Box,
  plan: ListChecks,
  demo: Clapperboard,
  "project-photo": Camera,
  material: Box,
  presentation: Camera,
};

function jobTime(job: QueueJob) {
  const value = job.finishedAt || job.startedAt || job.createdAt;
  const label = job.finishedAt
    ? "Finished"
    : job.startedAt
      ? "Started"
      : "Added";

  return { label, value };
}

export function QueueJobCard({
  job,
  busy,
  onAction,
}: {
  job: QueueJob;
  busy: boolean;
  onAction: (path: string) => void;
}) {
  const label = job.label || queueKindLabel(job.kind);
  const title = job.assetName || label;
  const Icon = kindIcons[job.kind] || Box;
  const time = jobTime(job);
  const canCancel = job.canCancel !== false && ["queued", "running", "cancelling", "waiting"].includes(job.status);
  const showProgress =
    ["running", "queued"].includes(job.status) &&
    ["model", "project-photo", "material", "design", "design-from-model", "design-update"].includes(job.kind);

  return (
    <Card className="queue-job">
      <div className="queue-job-icon" data-kind={job.kind}>
        <Icon aria-hidden="true" />
      </div>
      <div className="queue-job-content">
        <div className="queue-job-heading">
          <div>
            <h3>{title}</h3>
            <div className="queue-job-meta">
              {label !== title && (
                <>
                  <span>{label}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <time dateTime={time.value}>
                {time.label} {new Date(time.value).toLocaleString()}
              </time>
            </div>
          </div>
          <div className="queue-job-badges">
            <StatusBadge status={job.status} />
          </div>
        </div>

        {job.projectId && (
          <Link
            className="queue-job-project"
            to="/projects/$projectId"
            params={{ projectId: job.projectId }}
          >
            {job.projectName}
          </Link>
        )}

        {showProgress && (
          <div className="queue-job-progress">
            <Progress
              value={job.progress || 0}
              label={job.phase || job.status}
              status={job.status}
            />
          </div>
        )}

        {job.status === "failed" && (
          <div className="queue-failure-guidance">
            <p>
              {job.canCancel === false
                ? "Drafting failed. Return to the form to try again."
                : job.error
                  ? describeError(job.error.split("\n")[0])
                  : "This job stopped before finishing."}
            </p>
            {job.projectId &&
              (job.modelId ? (
                <Button variant="outline" asChild>
                  <Link
                    to="/projects/$projectId/models/$modelId"
                    params={{ projectId: job.projectId, modelId: job.modelId }}
                    search={{ view: "3d", section: "activity" }}
                  >
                    Open {title}
                  </Link>
                </Button>
              ) : (
                <Button variant="outline" asChild>
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: job.projectId }}
                  >
                    Open {job.projectName || "project"}
                  </Link>
                </Button>
              ))}
          </div>
        )}
        {job.error && (
          <details className="queue-job-error">
            <summary>Technical details</summary>
            <p>{job.error}</p>
          </details>
        )}
      </div>

      {(canCancel || job.resumePath) && (
        <div className="queue-job-actions">
          {job.resumePath ? (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onAction(job.resumePath!)}
            >
              <RotateCcw aria-hidden="true" />
              Resume
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => onAction("queue/" + job.id + "/cancel")}
            >
              {job.status === "running" ? (
                <Square aria-hidden="true" />
              ) : (
                <X aria-hidden="true" />
              )}
              {job.status === "queued"
                ? "Remove"
                : job.status === "cancelling"
                  ? "Retry stop"
                  : "Stop"}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
