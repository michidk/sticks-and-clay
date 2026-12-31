import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceSkeleton } from "@/components/loading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { request } from "@/lib/client";

// An asset has one page: its newest version's studio, which switches between versions.
// Assets without a version yet are ideas, which live in the project's Assets tab.
export const Route = createFileRoute("/projects/$projectId/assets/$assetId/")({ component: AssetRedirect });

type Summary = {
  project: { assetType: string };
  assetVersions: { id: string; assetId?: string | null; createdAt: string }[];
};

function AssetRedirect() {
  const { projectId, assetId } = Route.useParams();
  const navigate = Route.useNavigate();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    request<Summary>(`projects/${projectId}?summary=true&versions=false`)
      .then((data) => {
        if (!active) return;
        const newest = data.assetVersions
          .filter((version) => version.assetId === assetId)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
        if (newest)
          void navigate({
            to: "/projects/$projectId/models/$modelId",
            params: { projectId, modelId: newest.id },
            search: { view: data.project.assetType === "model" ? "3d" : "target", section: "review" },
            replace: true,
          });
        else void navigate({ to: "/projects/$projectId", params: { projectId }, search: { tab: "assets", stage: "idea" }, replace: true });
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Could not open this asset"); });
    return () => { active = false; };
  }, [projectId, assetId, navigate]);
  return <main>{error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : <WorkspaceSkeleton />}</main>;
}
