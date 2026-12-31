import type { jobs, assetVersions as models, batches, projects, runs } from "../db/schema";
import type { AssetType } from "./asset-types";

export const queueKindLabels: Record<string, string> = {
  design: "Design reference",
  "design-update": "Design revision",
  "design-from-model": "Design update from model",
  "project-name": "Project name draft",
  "idea-title": "Idea title draft",
  "project-brief": "Project brief draft",
  "model-brief": "Model brief draft",
  "graphic-brief": "Graphic brief draft",
  "design-mockups": "Design mockups",
  model: "Model build",
  plan: "Collection plan",
  demo: "Collection render",
  "project-photo": "Project photography",
  material: "PBR material",
  "material-assignment": "Material assignment",
  presentation: "Saved version render",
};

/** The "model" job builds whatever the project makes; name it by asset type. */
export const assetBuildLabels: Record<AssetType, string> = {
  model: "Model build",
  graphic: "Graphic build",
  svg: "SVG build",
  pixel: "Pixel art build",
  cad: "CAD build",
};

export function queueKindLabel(kind: string, assetType?: AssetType) {
  if (kind === "model" && assetType) return assetBuildLabels[assetType];
  return queueKindLabels[kind] || roleLabel(kind);
}

/** Endpoint that resumes or retries a failed job, mirroring the server's resume rules. */
function resumePath(
  job: typeof jobs.$inferSelect,
  model?: { id: string; status: string },
  project?: { id: string; status: string },
) {
  if (job.status !== "failed") return undefined;
  if (["project-photo", "design-mockups", "presentation", "material", "material-assignment"].includes(job.kind))
    return `queue/${job.id}/resume`;
  if (job.kind === "model" && model?.status === "failed") return `models/${model.id}/retry`;
  if (["plan", "demo"].includes(job.kind)) return `batches/${job.targetId}/resume`;
  if (job.kind === "design" && project?.status === "failed") return `projects/${project.id}/retry-design`;
  return undefined;
}

const roleLabels: Record<string, string> = {
  "visual-target": "Visual target",
  "production-planner": "Production plan",
  builder: "Build",
  photographer: "Photography",
  judge: "Judge",
  designer: "Design reference",
  "graphic-designer": "Design reference",
  planner: "Collection plan",
  "graphic-planner": "Collection plan",
  graphic: "Graphic",
  svg: "SVG generation",
  "svg-designer": "Design reference",
  "svg-design-update": "Design update",
  "svg-planner": "Collection plan",
  pixel: "Pixel art generation",
  "pixel-judge": "Pixel art review",
  "pixel-designer": "Design reference",
  "pixel-design-update": "Design update",
  "pixel-planner": "Collection plan",
  texture: "Texture",
  "material-builder": "Material build",
  "material-judge": "Material review",
  "material-planner": "Material plan",
  "design-mockup": "Design mockup",
};
/** Readable label for an AI role or queue kind. */
export function roleLabel(role: string) {
  const label =
    roleLabels[role] || queueKindLabels[role] || role.replaceAll("-", " ");
  return label[0].toUpperCase() + label.slice(1);
}

export function queueJobView(
  job: typeof jobs.$inferSelect,
  assets: Pick<
    typeof models.$inferSelect,
    "id" | "name" | "batchId" | "projectId" | "phase" | "progress" | "status"
  >[],
  collections: Pick<typeof batches.$inferSelect, "id" | "projectId">[],
  workspaces: Pick<
    typeof projects.$inferSelect,
    "id" | "name" | "phase" | "progress" | "status" | "assetType"
  >[],
) {
  const model = assets.find(
    (asset) =>
      asset.id ===
      (job.kind === "design-from-model"
        ? job.checkpoint.modelId
        : job.targetId),
  );
  const batch = collections.find((batch) => batch.id === job.targetId);
  const project = workspaces.find(
    (project) =>
      project.id === (model?.projectId || batch?.projectId || job.targetId),
  );
  const label = queueKindLabel(job.kind, project?.assetType);
  return {
    id: job.id,
    kind: job.kind,
    status: job.status,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    error: job.error,
    name: model ? `${label} · ${model.name}` : label,
    label,
    assetName: model?.name,
    resumePath: resumePath(job, model, project),
    projectId: project?.id,
    modelId: model?.id,
    projectName: project?.name,
    phase:
      job.kind === "model"
        ? model?.phase
        : job.kind === "design"
          ? project?.phase
          : label,
    progress:
      job.status === "done"
        ? 100
        : job.kind === "model"
          ? model?.progress
          : job.kind === "design"
            ? project?.progress
            : job.kind === "project-photo" &&
                job.checkpoint["agent:photographer:0"]
              ? 60
              : 5,
  };
}

export function immediateRunView(
  run: Pick<
    typeof runs.$inferSelect,
    | "id"
    | "role"
    | "status"
    | "createdAt"
    | "finishedAt"
    | "error"
    | "projectId"
    | "modelId"
  >,
  project?: Pick<typeof projects.$inferSelect, "id" | "name">,
) {
  return {
    id: run.id,
    kind: run.role,
    status: run.status,
    createdAt: run.createdAt,
    startedAt: run.createdAt,
    finishedAt: run.finishedAt,
    error: run.error,
    name: queueKindLabel(run.role),
    label: queueKindLabel(run.role),
    projectId: run.projectId,
    modelId: run.modelId || undefined,
    projectName: project?.name,
    canCancel: false,
  };
}
