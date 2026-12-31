import { finishedAssetReferences } from "./-lib/finished-asset-references";
import { ProjectResolution } from "./-components/project-resolution";
import { ProjectSvgIntent } from "./-components/project-svg-intent";
import { GenerationDialog } from "./-components/generation-dialog";
import { AssetDrafts } from "./-components/asset-drafts";
import { ExportPanel } from "./-components/export";
import { ProjectActionsMenu } from "@/components/project-actions-menu";
import { DesignMockupStep } from "./-components/design-mockups";
import { DesignReference } from "./-components/design-reference";
import { AssetCard } from "./-components/asset-card";
import {
  collectionAssetGroups,
  collectionSummary,
  projectState,
} from "@/lib/project-summary";
import { ProjectSetup } from "./-components/project-setup";
import { ImportModel } from "./-components/import-model";
import { WorkerNotice } from "@/components/worker-notice";
import { MaterialPanel } from "./-components/materials";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { assetStage, latestSourceRun } from "@/lib/board";
import { stageMeanings } from "./-components/stage-meanings";
import { WorkspaceSkeleton } from "@/components/loading";
import { AssetImage } from "@/components/asset-image";
import { LightboxProvider } from "@/components/image-lightbox";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { StatusBadge } from "@/components/status";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { usePageTitle } from "@/hooks/use-page-title";
import { markdownColorComponents } from "@/components/markdown-color";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { z } from "zod";
import { Activity as ActivityIcon, Download, Plus } from "lucide-react";
import { request, json, costSummary, fileUrl, previewUrl } from "../../../lib/client";
import { assetTypeLabels, type AssetType } from "@/lib/asset-types";
import { PendingModel } from "./-components/pending-model";
import { failedBatchFor, pendingCollectionItems } from "./-lib/collection";
import { History } from "./-components/history";
import { queueKindLabel } from "@/lib/queue-view";

// Design the collection, make and decide on its assets, export them, and see what it cost.
const tabs = ["design", "assets", "export", "activity"] as const;
export type ProjectTab = (typeof tabs)[number];
const designViews = ["reference", "mockups", "materials"] as const;
type DesignView = (typeof designViews)[number];
// Ready is the owner's marker on an idea, not a place of its own: ready ideas list with the others.
const assetStages = ["idea", "progress", "review", "done"] as const;
type AssetStage = (typeof assetStages)[number];
type Search = { tab?: ProjectTab; view?: DesignView; stage?: AssetStage };
// Earlier layouts: Style, the eight-step workflow strip, the stage tabs and the History tab.
const legacyTabs: Record<string, Search> = {
  style: { tab: "design" },
  mockups: { tab: "design", view: "mockups" },
  materials: { tab: "design", view: "materials" },
  ideas: { tab: "assets", stage: "idea" },
  idea: { tab: "assets", stage: "idea" },
  ready: { tab: "assets", stage: "idea" },
  progress: { tab: "assets", stage: "progress" },
  review: { tab: "assets", stage: "review" },
  done: { tab: "assets", stage: "done" },
  board: { tab: "assets" },
  models: { tab: "assets" },
  collection: { tab: "export" },
  history: { tab: "activity" },
};
export const Route = createFileRoute("/projects/$projectId/")({
  validateSearch: z
    .object({
      tab: z.string().optional().catch(undefined),
      view: z.string().optional().catch(undefined),
      stage: z.string().optional().catch(undefined),
    })
    .transform(({ tab, stage, view }): Search => {
      const legacy = tab ? legacyTabs[tab] : undefined;
      const search: Search = {
        tab: legacy?.tab ?? ((tabs as readonly string[]).includes(tab ?? "") ? (tab as ProjectTab) : undefined),
        view: legacy?.view ?? ((designViews as readonly string[]).includes(view ?? "") ? (view as DesignView) : undefined),
        stage: legacy?.stage ?? (stage === "ready" ? "idea" : (assetStages as readonly string[]).includes(stage ?? "") ? (stage as AssetStage) : undefined),
      };
      if (!search.tab && search.stage) search.tab = "assets";
      return Object.fromEntries(Object.entries(search).filter(([, value]) => value)) as Search;
    }),
  component: ProjectPage,
});
function ProjectPage() {
  const { projectId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [data, setData] = useState<any>(),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [generate, setGenerate] = useState(false),
    [busy, setBusy] = useState(false),
    [previewModelId, setPreviewModelId] = useState<string | null>(null);
  usePageTitle(data?.project?.name);
  const setTab = (tab: ProjectTab, rest: Omit<Search, "tab"> = {}) =>
    navigate({ search: { tab, ...rest }, resetScroll: false });
  async function load() {
    const d = await request(`projects/${projectId}?summary=true&versions=false`);
    setData(d);
    return d;
  }
  useEffect(() => {
    setData(undefined);
    setPreviewModelId(null);
    setQuery("");
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    const refresh = () =>
      request(`projects/${projectId}?summary=true&versions=false`, { signal: controller.signal })
        .then((d) => {
          if (active) {
            setData(d);
            setError("");
          }
        })
        .catch((e) => {
          if (active) setError(e.message);
        })
        .finally(() => {
          if (active) timer = setTimeout(refresh, 2500);
        });
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [projectId]);
  if (!data)
    return (
      <main>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : (
          <WorkspaceSkeleton />
        )}
      </main>
    );
  const p = data.project,
    rs = data.runs;
  const isGraphics = p.assetType !== "model";
  const assetSingular = isGraphics ? "graphic" : "model";
  const ready = p.status === "ready";
  if (!["ready", "review"].includes(p.status)) {
    return (
      <ProjectSetup
        project={p}
        error={error}
        retrying={busy}
        onRetry={async () => {
          setBusy(true);
          setError("");
          try {
            await request(`projects/${projectId}/retry-design`, json({}));
            await load();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
    );
  }
  const total = rs.reduce(
    (a: any, r: any) => ({
      cost: a.cost + (r.estimatedCost || 0),
      unpriced: a.unpriced + (r.estimatedCost === null ? 1 : 0),
    }),
    { cost: 0, unpriced: 0 },
  );
  // Assets returned to Ideas (an aborted first attempt) keep their versions but leave the collection.
  const inIdeas = new Set(data.assets?.filter((asset: any) => asset.inIdea).map((asset: any) => asset.id));
  const collectionVersions = data.assetVersions.filter((version: any) => !inIdeas.has(version.assetId));
  const collection = collectionSummary(collectionVersions, data.batches);
  const modelGroups = collectionAssetGroups(collectionVersions);
  const collectionModels = modelGroups.map((group) => group.representative);
  const modelGroupByRepresentative = new Map(
    modelGroups.map((group) => [group.representative.id, group]),
  );
  const activeWork = data.activeJobs?.find((job: any) => job.kind !== "model");
  const designUpdating = data.activeJobs?.some((job: any) => ["design", "design-from-model", "design-update"].includes(job.kind)) || false;
  const state = activeWork
    ? { label: `${queueKindLabel(activeWork.kind, p.assetType)} · ${activeWork.status}`, tone: activeWork.status === "queued" ? "queued" : "running" }
    : projectState(p.status, collection);
  const pending = pendingCollectionItems(data.batches, collectionVersions);
  // Collection renders that failed after the models existed belong on those models' cards.
  const renderFailureByRepresentative = new Map(
    modelGroups.map((group) => [
      group.representative.id,
      failedBatchFor(data.batches, group.assets),
    ]),
  );
  const needsAttention = (m: any) =>
    m.verdict === "limit_reached" ||
    ["failed", "awaiting_approval"].includes(m.status) ||
    Boolean(renderFailureByRepresentative.get(m.id));
  const ideas = data.ideas || [];
  const stageCounts: Record<AssetStage, number> = {
    idea: ideas.length,
    progress: collectionModels.filter((m: any) => assetStage(m) === "progress").length + pending.length,
    review: collectionModels.filter((m: any) => assetStage(m) === "review").length,
    done: collectionModels.filter((m: any) => assetStage(m) === "done").length,
  };
  // The Assets tab opens on what needs the owner next: decisions, then running work, then unstarted ideas.
  const firstStage = (["review", "progress", "idea", "done"] as const).find((id) => stageCounts[id]) ?? "idea";
  const activeTab: ProjectTab = search.tab ?? (ready ? "assets" : "design");
  const stage: AssetStage = search.stage ?? firstStage;
  const matches = (text: string) =>
    text.toLowerCase().includes(query.toLowerCase().trim());
  const visibleModels = collectionModels.filter(
    (m: any) => assetStage(m) === stage && matches((data.assets?.find((asset: { id: string; title: string | null }) => asset.id === m.assetId)?.title || m.name) + " " + m.prompt),
  );
  const visiblePending = stage === "progress" ? pending.filter((item) => matches(item.batch.prompt)) : [];
  async function resumeBatch(id: string) {
    setBusy(true);
    setError("");
    try {
      await request("batches/" + id + "/resume", json({}));
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const designView: DesignView = search.view === "materials" && isGraphics ? "reference" : search.view ?? "reference";
  const mockups = data.mockups || [];
  const designViewList: [DesignView, string][] = [
    ["reference", `Reference · v${p.designVersion}`],
    ["mockups", mockups.length ? `Mockups · ${mockups.length}` : "Mockups"],
    ...(!isGraphics ? [["materials", "Materials"] as [DesignView, string]] : []),
  ];
  const attentionIn = (id: AssetStage) =>
    collectionModels.filter((model: any) => assetStage(model) === id && needsAttention(model)).length +
    (id === "progress" ? pending.filter((item) => item.batch.status === "failed").length : 0);
  const stageTitles: Record<AssetStage, string> = { idea: "Ideas", progress: "In progress", review: "Needs review", done: "Done" };
  const stageEmpty: Record<AssetStage, [string, string]> = {
    idea: ["No ideas waiting", "Add a brief for each asset you want. Starting one queues paid generation."],
    progress: ["Nothing in progress", "Start an idea to queue generation."],
    review: ["Nothing to review", "Finished assets wait here for your decision."],
    done: ["Nothing accepted yet", "Accept reviewed assets to mark them done."],
  };
  return (
    <main className="project-overview">
      <Breadcrumbs
        items={[{ label: "Projects", link: { to: "/projects" } }, { label: p.name }]}
      />
      <section className="page-header">
        <div>
          <h1>{p.name}</h1>
          <div className="page-meta">
            <StatusBadge tone={state.tone as any}>{state.label}</StatusBadge>
            <span>{assetTypeLabels[p.assetType as AssetType]}</span>
            <Button variant="link" size="bare" className="page-meta-link" asChild>
              <Link
                to="/projects/$projectId"
                params={{ projectId }}
                search={{ tab: "activity" }}
                resetScroll={false}
                aria-label={`Activity: ${rs.length} AI requests, estimated cost ${costSummary(total.cost)}`}
                title="View activity"
                aria-current={activeTab === "activity" ? "page" : undefined}
              >
                <ActivityIcon size={13} aria-hidden="true" />
                {rs.length} {rs.length === 1 ? "request" : "requests"} · {costSummary(total.cost)}
                {total.unpriced ? ` (${total.unpriced} unpriced)` : ""}
              </Link>
            </Button>
          </div>
        </div>
        <div className="page-actions">
          {!p.archivedAt && (
            <Button onClick={() => setGenerate(true)}>
              <Plus size={17} /> Add asset
            </Button>
          )}
          <ProjectActionsMenu
            className="project-header-menu"
            project={p}
            onChanged={load}
            onDeleted={() => navigate({ to: "/projects" })}
          />
          {!ready && activeTab !== "design" && (
            <Button variant="outline" onClick={() => setTab("design")}>Review design</Button>
          )}
        </div>
      </section>
      {p.archivedAt && (
        <Alert className="mb-4">
          <AlertDescription>
            This project is archived. It stays readable, but generation is paused until you unarchive it from the actions menu.
          </AlertDescription>
        </Alert>
      )}
      {!ready && (
        <p className="note">
          Approve the design reference to start generating assets.
          Ideas can be saved before approval.
        </p>
      )}
      {designUpdating && (
        <Alert className="mb-4">
          <AlertDescription>
            A design update is in progress. Review and approve the new revision when it finishes.
          </AlertDescription>
        </Alert>
      )}
      {data.workerHealthy === false && !!data.activeJobs?.length && (
        <WorkerNotice />
      )}
      {error && (
        <Alert variant="destructive" role="alert" className="error">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <section className="workspace-tabs">
        <Tabs value={activeTab} onValueChange={(value) => setTab(value as ProjectTab)}>
          <TabsList variant="line" className="tabs project-tabs" aria-label="Project sections">
            <TabsTrigger value="design">
              Design <span className="tab-hint">{ready ? `v${p.designVersion}` : "Needs approval"}</span>
            </TabsTrigger>
            <TabsTrigger value="assets">
              Assets {collectionModels.length + ideas.length + pending.length > 0 && <span className="count">{collectionModels.length + ideas.length + pending.length}</span>}
              {stageCounts.review > 0 && <span className="tab-attention">{stageCounts.review} to review</span>}
            </TabsTrigger>
            <TabsTrigger value="export">
              Export {stageCounts.done > 0 && <span className="count">{stageCounts.done}</span>}
            </TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>
        </Tabs>
        {activeTab === "design" && (
          <Tabs value={designView} onValueChange={(value) => setTab("design", { view: value as DesignView })}>
            <TabsList variant="line" className="tabs compact" aria-label="Design views">
              {designViewList.map(([id, title]) => (
                <TabsTrigger value={id} key={id}>{title}</TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
        {activeTab === "design" && designView === "reference" && p.description && (
          <details className="overview-brief">
            <summary>Original brief</summary>
            <div className="overview-description markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownColorComponents}>{p.description}</ReactMarkdown>
            </div>
          </details>
        )}
        {activeTab === "design" && designView === "materials" && ready && (
          <MaterialPanel key={projectId} projectId={projectId} />
        )}
        {activeTab === "design" && designView === "materials" && !ready && (
          <Empty className="empty">
            <EmptyHeader>
              <EmptyTitle>Materials need an approved design</EmptyTitle>
              <EmptyDescription>Approve the design reference first.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
        {activeTab === "design" && designView === "mockups" && !ready && (
          <Empty className="empty">
            <EmptyHeader>
              <EmptyTitle>Mockups need an approved design</EmptyTitle>
              <EmptyDescription>Approve the design reference first. Mockups are paid concept images generated from it.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => setTab("design", { view: "reference" })}>Review design</Button>
            </EmptyContent>
          </Empty>
        )}
        {activeTab === "design" && designView === "mockups" && ready && (
          <LightboxProvider>
            <DesignMockupStep
              assets={data.assets}
              key={projectId}
              projectId={projectId}
              version={p.designVersion}
              design={p.design}
              assetType={p.assetType}
              mockups={mockups}
              items={data.mockupItems || []}
              references={p.references}
              onRefresh={load}
            />
          </LightboxProvider>
        )}
        {activeTab === "design" && designView === "reference" && (
          <>
            {(p.assetType === "pixel" || p.assetType === "graphic") && (
              <ProjectResolution
                projectId={projectId} type={p.assetType} workshop={p.workshop}
                disabled={Boolean(p.archivedAt)} onSaved={load}
              />
            )}
            {p.assetType === "svg" && (
              <ProjectSvgIntent
                projectId={projectId} workshop={p.workshop}
                disabled={Boolean(p.archivedAt)} onSaved={load}
              />
            )}
            <DesignReference
              key={projectId}
              project={p}
              assetImages={finishedAssetReferences(data.assetVersions, data.runs)}
              revisions={data.revisions}
              updates={data.designUpdates || []}
              updating={designUpdating}
              onOpenMockups={() => setTab("design", { view: "mockups" })}
              onSaved={async (approved) => {
                await load();
                if (approved) setTab("assets");
              }}
            />
          </>
        )}
        {activeTab === "export" && (
          <>
            <div className="stage-head">
              <div>
                <h2>Export</h2>
                <p className="muted">Zip every saved file of the accepted assets. Collection renders follow below.</p>
              </div>
            </div>
            <ExportPanel projectId={projectId} projectName={p.name} models={data.assetVersions} />
            {isGraphics &&
              data.batches
                .filter(
                  (b: any) =>
                    b.preview?.sheet &&
                    collectionModels.some((model) => model.batchId === b.id),
                )
                .map((b: any) => (
                  <section className="panel collection-preview" key={b.id}>
                    <div className="section-title">
                      <h3>Every finished {assetSingular} in this batch</h3>
                      <Button variant="outline" size="sm" asChild>
                        <a href={fileUrl(b.preview.sheet)} download>
                          <Download size={14} aria-hidden="true" /> Download sheet
                        </a>
                      </Button>
                    </div>
                    <div className="collection-renders">
                      <a
                        href={previewUrl(b.preview.sheet)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <AssetImage
                          src={fileUrl(b.preview.sheet)}
                          alt={`Grid of every ${assetSingular} in the batch`}
                        />
                        <span>Collection sheet</span>
                      </a>
                    </div>
                  </section>
                ))}
            {!isGraphics &&
              data.batches
                .filter(
                  (b: any) =>
                    b.preview &&
                    collectionModels.some((model) => model.batchId === b.id),
                )
                .map((b: any) => (
                  <section className="panel collection-preview" key={b.id}>
                    <div className="section-title">
                      <h3>Scale lineup and demo scene</h3>
                      <Button variant="outline" size="sm" asChild>
                        <a href={fileUrl(b.preview.blend)} download>
                          <Download size={14} aria-hidden="true" /> Download demo scene
                        </a>
                      </Button>
                    </div>
                    <div className="collection-renders">
                      <a
                        href={previewUrl(b.preview.lineup)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <AssetImage
                          src={fileUrl(b.preview.lineup)}
                          alt="Collection at consistent scale"
                        />
                        <span>Scale lineup</span>
                      </a>
                      <a
                        href={previewUrl(b.preview.scene)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <AssetImage
                          src={fileUrl(b.preview.scene)}
                          alt="Collection demo scene"
                        />
                        <span>Demo scene</span>
                      </a>
                    </div>
                  </section>
                ))}
          </>
        )}
        {activeTab === "activity" && <History runs={rs} models={data.assetVersions} />}
        {activeTab === "assets" && (
          <>
            <div className="stage-head">
              <div className="stage-chips" role="group" aria-label="Asset stage">
                {assetStages.map((id) => {
                  const attention = attentionIn(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className="stage-chip"
                      aria-pressed={stage === id}
                      onClick={() => navigate({ search: { tab: "assets", stage: id }, resetScroll: false })}
                    >
                      {stageTitles[id]}
                      {stageCounts[id] > 0 && <span className="count">{stageCounts[id]}</span>}
                      {attention > 0 && <span className="stage-chip-attention">{attention} need{attention === 1 ? "s" : ""} attention</span>}
                    </button>
                  );
                })}
              </div>
              <div className="stage-actions">
                {stageCounts[stage] > 0 && stage !== "idea" && (
                  <Input
                    aria-label="Search collection"
                    placeholder="Search assets"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                )}
                {stage === "review" && ready && !isGraphics && !p.archivedAt && <ImportModel projectId={projectId} />}
              </div>
            </div>
            <p className="muted stage-meaning">{stageMeanings[stage]}</p>
            {!stageCounts[stage] ? (
              <Empty className="empty">
                <EmptyHeader>
                  <EmptyTitle>{stageEmpty[stage][0]}</EmptyTitle>
                  <EmptyDescription>{stageEmpty[stage][1]}</EmptyDescription>
                </EmptyHeader>
                {stage === "idea" && !p.archivedAt && (
                  <EmptyContent>
                    <Button onClick={() => setGenerate(true)}><Plus size={17} /> Add asset</Button>
                  </EmptyContent>
                )}
              </Empty>
            ) : stage === "idea" ? (
              <AssetDrafts
                assetType={p.assetType}
                key={projectId + stage}
                projectId={projectId}
                ideas={ideas}
                designVersion={p.designVersion}
                isGraphics={isGraphics}
                ready={ready}
                onRefresh={load}
              />
            ) : (
              <>
                <div className="model-grid">
                  {visiblePending.map((item) => (
                    <PendingModel
                      key={item.key}
                      batch={item.batch}
                      index={item.index}
                      busy={busy}
                      onResume={() => resumeBatch(item.batch.id)}
                      assetType={p.assetType}
                    />
                  ))}
                  {visibleModels.map((m: any) => {
                    const group = modelGroupByRepresentative.get(m.id);
                    const modelIds = new Set(
                      group?.assets.map((model) => model.id) || [m.id],
                    );
                    const root: any = group?.root || m;
                    const forkParent =
                      root.branchKind === "fork" &&
                      data.assetVersions.find((x: any) => x.id === root.parentModelId);
                    const lineage = [
                      group && group.assets.length > 1
                        ? `Version ${group.assets.length}`
                        : "",
                      forkParent
                        ? `Fork of ${forkParent.name.replaceAll("_", " ")}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <AssetCard
                        asset={data.assets?.find((asset: { id: string }) => asset.id === m.assetId)}
                        key={m.id}
                        projectId={projectId}
                        model={m}
                        lineage={lineage || undefined}
                        batch={data.batches.find((b: any) => b.id === m.batchId)}
                        currentDesignVersion={p.designVersion}
                        designReady={ready}
                        archived={!!p.archivedAt}
                        deleteTarget={{ id: root.id, versions: group?.assets.length ?? 1 }}
                        renderFailure={renderFailureByRepresentative.get(m.id)}
                        resumingBatch={busy}
                        onResumeBatch={resumeBatch}
                        activeJobs={(data.activeJobs || []).filter((job: any) => job.modelId === m.id && job.kind !== "model")}
                        isGraphics={isGraphics}
                        assetType={p.assetType}
                        cost={rs
                          .filter((r: any) => modelIds.has(r.modelId))
                          .reduce(
                            (a: number, r: any) => a + (r.estimatedCost || 0),
                            0,
                          )}
                        sourceRunId={latestSourceRun(rs, m.id)}
                        previewing={previewModelId === m.id}
                        onPreview={setPreviewModelId}
                        onRefresh={load}
                        onError={setError}
                        onReturnedToIdea={() => navigate({ search: { tab: "assets", stage: "idea" }, resetScroll: false })}
                      />
                    );
                  })}
                  {!visibleModels.length && !visiblePending.length && (
                    <Empty className="empty-compact col-span-full">
                      <EmptyHeader>
                        <EmptyTitle>No matching assets</EmptyTitle>
                        <EmptyDescription>Try another search.</EmptyDescription>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button variant="outline" onClick={() => setQuery("")}>
                          Show all
                        </Button>
                      </EmptyContent>
                    </Empty>
                  )}
                </div>
              </>
            )}
          </>
        )}
      </section>
      <GenerationDialog
        assetType={p.assetType}
        projectId={projectId}
        designVersion={p.designVersion}
        ready={ready}
        isGraphics={isGraphics}
        open={generate}
        onOpenChange={setGenerate}
        onRefresh={load}
        onSaved={async () => {
          await load();
          navigate({ search: { tab: "assets", stage: "idea" }, resetScroll: false });
        }}
      />
    </main>
  );
}
