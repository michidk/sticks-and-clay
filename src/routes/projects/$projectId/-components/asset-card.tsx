import type { AssetType } from "@/lib/asset-types";
import { RenameButton } from "@/components/rename";
import { AssetCardActions } from "@/components/asset-card-actions";
import { describeError } from "@/lib/error-message";
import { Link } from "@tanstack/react-router";
import { Boxes } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AssetImage } from "@/components/asset-image";
import { ModelViewer } from "@/components/ui/model-viewer/lazy";
import { ViewerSkeleton } from "@/components/loading";
import { TriangleCount } from "@/components/triangle-count";
import { Progress, StatusBadge, VerdictBadge } from "@/components/status";
import { costSummary, fileUrl } from "@/lib/client";
import { queueKindLabel } from "@/lib/queue-view";

const finished = ["done", "failed", "cancelled"];

/** One collection entry: a model or graphic with its current state and files. */
export function AssetCard({
  projectId,
  asset,
  model,
  isGraphics,
  assetType,
  cost,
  sourceRunId,
  lineage,
  batch,
  currentDesignVersion,
  designReady,
  archived = false,
  deleteTarget,
  renderFailure,
  resumingBatch = false,
  onResumeBatch,
  previewing,
  onPreview,
  onRefresh,
  onError,
  onReturnedToIdea,
  activeJobs = [],
}: {
  projectId: string;
  asset?: { id: string; title?: string | null; references: string[]; referenceNotes: Record<string, string> };
  model: any;
  isGraphics: boolean;
  assetType?: AssetType;
  cost: number;
  sourceRunId?: string;
  lineage?: string;
  /** The generation request this asset came from; its design version is frozen. */
  batch?: { designVersion: number };
  currentDesignVersion: number;
  designReady: boolean;
  archived?: boolean;
  /** The collection entry to delete (its root asset) and how many versions it holds. */
  deleteTarget?: { id: string; versions: number };
  /** The batch whose collection render failed after this model finished. */
  renderFailure?: { id: string; error?: string };
  resumingBatch?: boolean;
  onResumeBatch?: (batchId: string) => void;
  previewing: boolean;
  onPreview: (id: string | null) => void;
  onRefresh: () => Promise<unknown>;
  onError: (message: string) => void;
  /** Called after the asset was returned to ideas, once the project is refreshed. */
  onReturnedToIdea?: () => void;
  activeJobs?: { id: string; kind: string; status: string }[];
}) {
  const m = model;
  const name = asset?.title || m.name.replaceAll("_", " ");
  const modelLink = {
    to: "/projects/$projectId/models/$modelId" as const,
    params: { projectId, modelId: m.id },
  };
  const working = !finished.includes(m.status);
  const outdated = !!batch && batch.designVersion < currentDesignVersion;
  return (
    <Card className="model-card">

      <div className={`model-cover${isGraphics ? " graphic-cover" : ""}`}>
        {isGraphics && m.artifacts?.image ? (
          <Link className="model-cover-image" {...modelLink} search={{ view: "3d", section: "review" }}>
            <AssetImage src={fileUrl(m.artifacts.image)} pixelated={m.artifacts.format === "pixel"} alt={name} />
          </Link>
        ) : previewing && m.artifacts ? (
          <ModelViewer
            src={fileUrl(m.artifacts.glb)}
            aria-label={`${name} preview`}
            className="model-card-viewer"
            height="100%"
            showUi={false}
            defaultAutoRotate
            loadingFallback={<ViewerSkeleton overlay />}
          />
        ) : (
          <Link
            className="model-cover-image"
            {...modelLink}
            search={{ view: m.artifacts ? "3d" : "target", section: "review" }}
          >
            {m.artifacts?.renders?.[0] || m.visualTarget ? (
              <AssetImage
                src={fileUrl(m.artifacts?.renders?.[0] || m.visualTarget)}
                alt={name}
              />
            ) : (
              <div className="abstract">
                <Boxes size={44} strokeWidth={1} />
              </div>
            )}
            {!m.artifacts && m.visualTarget && (
              <span className="cover-provenance">Visual target</span>
            )}
          </Link>
        )}
        <StatusBadge status={m.status} verdict={m.verdict} accepted={Boolean(m.acceptedAt)} />
        {!isGraphics && m.artifacts && (
          <Button
            variant="outline"
            size="sm"
            className="cover-toggle"
            onClick={() => onPreview(previewing ? null : m.id)}
            aria-pressed={previewing}
          >
            {previewing ? "Show render" : "Preview in 3D"}
          </Button>
        )}
      </div>
      <div className="project-body">
        {activeJobs.map((job) => (
          <StatusBadge key={job.id} status={job.status}>
            {queueKindLabel(job.kind, assetType)} · {job.status}
          </StatusBadge>
        ))}
        {batch && outdated && (
          <StatusBadge tone="warning">Made from design v{batch.designVersion} · outdated</StatusBadge>
        )}
        <div className="flex items-center justify-between gap-2">
          <h3>
            <Link {...modelLink} search={{ view: "3d", section: "review" }}>{name}</Link>
          </h3>
          {asset && <RenameButton kind="asset" name={name} endpoint={`projects/${projectId}/assets/${asset.id}`} onSaved={onRefresh} />}
        </div>
        {(lineage || (m.status === "done" && m.verdict)) && (
          <div className="card-lineage">
            {lineage && <span className="model-branch-label">{lineage}</span>}
            {m.status === "done" && <VerdictBadge verdict={m.verdict} />}
          </div>
        )}
        <AssetCardActions
          className="card-actions card-decisions"
          projectId={projectId}
          version={m}
          name={name}
          asset={asset}
          rootId={deleteTarget?.id}
          versions={deleteTarget?.versions}
          isGraphics={isGraphics}
          archived={archived}
          designReady={designReady}
          outdated={outdated}
          sourceRunId={sourceRunId}
          renderFailure={renderFailure}
          resumingBatch={resumingBatch}
          onResumeBatch={onResumeBatch}
          cancelling={activeJobs.some((job) => job.status === "cancelling")}
          onRefresh={onRefresh}
          onError={onError}
          onReturnedToIdea={onReturnedToIdea}
        />
        <details className="card-brief">
          <summary>Brief</summary>
          <p>{m.prompt}</p>
        </details>
        {working && (
          <Progress value={m.progress} label={m.phase} status={m.status} />
        )}
        {m.artifacts?.stage === "geometry" && (
          <p className="note">Geometry only. Materials pending.</p>
        )}
        {isGraphics && m.feedback && !working && (
          <details className="note">
            <summary>Review {m.feedback.score}/100 · {m.feedback.summary}</summary>
            {m.verdict !== "approved" && m.feedback.improvements?.length > 0 && (
              <ul>
                {m.feedback.improvements.map((item: { priority: string; issue: string }, index: number) => (
                  <li key={index}>[{item.priority}] {item.issue}</li>
                ))}
              </ul>
            )}
          </details>
        )}
        {m.error && (
          <Alert variant="destructive" className="error">
            <AlertDescription>{describeError(m.error)}</AlertDescription>
          </Alert>
        )}
        {renderFailure && (
          <Alert variant="destructive" className="error">
            <AlertTitle>Collection renders failed</AlertTitle>
            <AlertDescription>
              <p>{isGraphics ? "The collection sheet for this batch did not render." : "The lineup and demo scene for this model did not render."}</p>
              <p className="break-all">
                {describeError(renderFailure.error) ||
                  "Rendering stopped before it finished."}
              </p>
            </AlertDescription>
          </Alert>
        )}
        <div className="card-meta">
          <span>
            {m.artifacts && !isGraphics ? (
              <TriangleCount artifacts={m.artifacts} suffix />
            ) : isGraphics && m.artifacts?.image ? (
              m.artifacts?.format === "svg" ? "SVG" : "PNG"
            ) : working ? (
              ""
            ) : (
              m.phase
            )}
          </span>
          <span>Est. {costSummary(cost)}</span>
        </div>
      </div>
    </Card>

  );
}
