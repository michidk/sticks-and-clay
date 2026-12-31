import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Boxes, FileText } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AssetImage } from "@/components/asset-image";
import { StatusBadge, VerdictBadge } from "@/components/status";
import { AssetCardActions } from "@/components/asset-card-actions";
import { latestSourceRun } from "@/lib/board";
import type { InboxItem } from "@/lib/inbox";
import { fileUrl, json, request } from "@/lib/client";
import { usePending } from "@/hooks/use-pending";

type Refresh = () => Promise<unknown>;

function ProjectLink({ item }: { item: InboxItem }) {
  return (
    <Link className="inbox-project" to="/projects/$projectId" params={{ projectId: item.entry.project.id }}>
      {item.entry.project.name}
    </Link>
  );
}

function VersionRow({ item, onRefresh }: { item: Extract<InboxItem, { kind: "version" }>; onRefresh: Refresh }) {
  const { entry, version, root, versions } = item;
  const { project } = entry;
  const asset = entry.assets?.find((candidate) => candidate.id === version.assetId);
  const name = asset?.title || version.name.replaceAll("_", " ");
  const image = version.artifacts?.image;
  const renders = version.artifacts?.renders;
  const cover = typeof image === "string" ? image : Array.isArray(renders) && typeof renders[0] === "string" ? renders[0] : version.visualTarget;
  const link = { to: "/projects/$projectId/models/$modelId" as const, params: { projectId: project.id, modelId: version.id } };
  const search = { view: version.artifacts ? (project.assetType === "model" ? "3d" : "target") : "target", section: "review" } as const;
  return (
    <li className="inbox-row">
      <Link {...link} search={search} className="inbox-cover" tabIndex={-1} aria-hidden="true">
        {cover ? <AssetImage src={fileUrl(cover)} alt="" width={320} pixelated={project.assetType === "pixel"} /> : <Boxes size={26} strokeWidth={1} />}
      </Link>
      <div className="inbox-body">
        <ProjectLink item={item} />
        <Link {...link} search={search} className="inbox-title">{name}</Link>
        <div className="inbox-meta">
          <StatusBadge status={version.status} verdict={version.verdict} accepted={version.status === "done" ? Boolean(version.acceptedAt) : undefined} />
          {version.status === "done" && <VerdictBadge verdict={version.verdict} />}
          <span>Version {versions}</span>
        </div>
      </div>
      <AssetCardActions
        className="inbox-actions"
        projectId={project.id}
        version={version}
        name={name}
        asset={asset}
        rootId={root.id}
        versions={versions}
        isGraphics={project.assetType !== "model"}
        archived={Boolean(project.archivedAt)}
        designReady={project.status === "ready"}
        sourceRunId={latestSourceRun(entry.runs, version.id)}
        onRefresh={onRefresh}
      />
    </li>
  );
}

function BatchRow({ item, onRefresh }: { item: Extract<InboxItem, { kind: "batch" }>; onRefresh: Refresh }) {
  const { batch, owed } = item;
  const pending = usePending();
  const [error, setError] = useState("");
  const send = (action: "resume" | "abort") => pending.run(action, async () => {
    setError("");
    try { await request(`batches/${batch.id}/${action}`, json({})); await onRefresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update this batch"); }
  });
  return (
    <li className="inbox-row">
      <span className="inbox-cover"><Boxes size={26} strokeWidth={1} aria-hidden="true" /></span>
      <div className="inbox-body">
        <ProjectLink item={item} />
        <span className="inbox-title" title={batch.prompt}>{batch.prompt.split("\n")[0] || "Planning assets"}</span>
        <div className="inbox-meta"><StatusBadge status={batch.status} /><span>{owed} planned</span></div>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      </div>
      <div className="inbox-actions">
        {batch.status === "failed" && <Button size="sm" variant="outline" disabled={pending.has("resume")} onClick={() => send("resume")}>Resume</Button>}
        {["queued", "planning"].includes(batch.status) && <Button size="sm" variant="outline" disabled={pending.has("abort")} onClick={() => send("abort")}>Abort</Button>}
      </div>
    </li>
  );
}

function DesignRow({ item }: { item: Extract<InboxItem, { kind: "design" }> }) {
  const { project } = item.entry;
  return (
    <li className="inbox-row">
      <span className="inbox-cover"><FileText size={26} strokeWidth={1} aria-hidden="true" /></span>
      <div className="inbox-body">
        <ProjectLink item={item} />
        <span className="inbox-title">Design v{project.designVersion}</span>
        <div className="inbox-meta"><StatusBadge status="review">Needs your approval</StatusBadge></div>
      </div>
      <div className="inbox-actions">
        <Button size="sm" asChild>
          <Link to="/projects/$projectId" params={{ projectId: project.id }} search={{ tab: "design" }}>Review design</Link>
        </Button>
      </div>
    </li>
  );
}

export function InboxList({ items, onRefresh }: { items: InboxItem[]; onRefresh: Refresh }) {
  return (
    <ul className="inbox-list">
      {items.map((item) =>
        item.kind === "design" ? <DesignRow key={`design-${item.entry.project.id}`} item={item} />
          : item.kind === "batch" ? <BatchRow key={item.batch.id} item={item} onRefresh={onRefresh} />
          : <VersionRow key={item.version.id} item={item} onRefresh={onRefresh} />)}
    </ul>
  );
}
