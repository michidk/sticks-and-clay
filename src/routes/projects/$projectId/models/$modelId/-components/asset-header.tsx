import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { request } from "@/lib/client";
import { usePageTitle } from "@/hooks/use-page-title";
import { AssetHistory, type AssetHistoryEntry } from "../../../-components/asset-history";
import { AssetCardActions } from "@/components/asset-card-actions";
import { StatusBadge, VerdictBadge, statusInfo } from "@/components/status";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { latestSourceRun } from "@/lib/board";
import { GenerationDialog } from "../../../-components/generation-dialog";
import { collectionAssetGroups } from "@/lib/project-summary";
import type { Workspace } from "../-lib/model";

const shortDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";

/** The versions of the asset that `modelId` belongs to, oldest first, and that version's place among them. */
export function assetVersions(data: Workspace, modelId: string) {
  const group = collectionAssetGroups(data.assetVersions).find((item) => item.assets.some((version) => version.id === modelId));
  const versions = [...(group?.assets ?? data.assetVersions.filter((version) => version.id === modelId))]
    .sort((a, b) => new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime());
  return { group, versions, number: versions.findIndex((version) => version.id === modelId) + 1 };
}

/**
 * The owner's controls for one asset, shared by the 3D and graphic pages: which version is shown,
 * its state, and the decision on it (Accept, Request changes, Resume …) where the evidence is.
 */
export function AssetHeaderControls({ data, projectId, modelId, onRefresh }: {
  data: Workspace;
  projectId: string;
  modelId: string;
  onRefresh: () => Promise<unknown>;
}) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const { group, versions, number } = assetVersions(data, modelId);
  const model = versions.find((version) => version.id === modelId);
  const asset = data.assets?.find((item) => item.id === model?.assetId);
  const name = asset?.title || model?.name.replaceAll("_", " ");
  usePageTitle(name && `${name} · ${data.project.name}`);
  if (!model || !name) return null;
  const isGraphics = data.project.assetType !== "model";
  const batch = data.batches.find((item) => item.id === model.batchId);
  const outdated = !!batch?.designVersion && batch.designVersion < data.project.designVersion;
  const toProject = (search?: { tab: "assets"; stage: "idea" }) =>
    void navigate({ to: "/projects/$projectId", params: { projectId }, search });
  return (
    <div className="asset-header-controls">
      <div className="asset-header-state">
        {versions.length > 1 ? (
          <Select
            value={modelId}
            onValueChange={(id) => void navigate({ to: "/projects/$projectId/models/$modelId", params: { projectId, modelId: id }, search: { view: isGraphics ? "target" : "3d", section: "review" } })}
          >
            <SelectTrigger aria-label={`Version ${number} of ${versions.length}`} className="asset-version-switch">
              <SelectValue>Version {number} of {versions.length}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {[...versions].reverse().map((version) => (
                <SelectItem key={version.id} value={version.id}>
                  Version {versions.indexOf(version) + 1} · {statusInfo(version.status, version.verdict, Boolean(version.acceptedAt)).label} · {shortDate(version.createdAt)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="asset-version-label">Version {number || 1}</span>
        )}
        <StatusBadge status={model.status} verdict={model.verdict} accepted={model.status === "done" ? Boolean(model.acceptedAt) : undefined} />
        {model.status === "done" && <VerdictBadge verdict={model.verdict} />}
      </div>
      <AssetCardActions
        onPage
        className="asset-header-actions"
        projectId={projectId}
        version={model}
        name={name}
        asset={asset}
        rootId={group?.root.id}
        versions={versions.length}
        isGraphics={isGraphics}
        archived={Boolean(data.project.archivedAt)}
        designReady={data.project.status === "ready"}
        outdated={outdated}
        sourceRunId={latestSourceRun(data.runs as never, model.id)}
        onRefresh={onRefresh}
        onReturnedToIdea={() => toProject({ tab: "assets", stage: "idea" })}
        onDeleted={() => toProject()}
      />
      {asset?.input && !data.project.archivedAt && (
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>Edit asset</Button>
      )}
      {editing && asset?.input && (
        <GenerationDialog assetType={data.project.assetType} idea={{ ...asset, input: asset.input }} projectId={projectId}
          designVersion={data.project.designVersion} ready={data.project.status === "ready"} isGraphics={isGraphics}
          open onOpenChange={setEditing} onRefresh={onRefresh} onSaved={async () => { await onRefresh(); }} />
      )}
    </div>
  );
}

/** Every state the asset was in and every change made to it, across its versions. */
export function AssetTimeline({ projectId, assetId, data, modelId }: { projectId: string; assetId: string; data: Workspace; modelId: string }) {
  const [entries, setEntries] = useState<AssetHistoryEntry[] | null>(null);
  useEffect(() => {
    let active = true;
    request<AssetHistoryEntry[]>(`projects/${projectId}/assets/${assetId}/history`)
      .then((next) => { if (active) setEntries(next); })
      .catch(() => { if (active) setEntries([]); });
    return () => { active = false; };
  }, [projectId, assetId]);
  const { versions } = assetVersions(data, modelId);
  if (!entries?.length) return null;
  return (
    <section className="asset-timeline">
      <h3>Asset history</h3>
      <AssetHistory projectId={projectId} entries={entries} view={data.project.assetType === "model" ? "3d" : "target"}
        versionNumbers={new Map(versions.map((version, index) => [version.id, index + 1]))} />
    </section>
  );
}
