import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Play } from "lucide-react";
import { InboxList } from "@/components/inbox";
import { CardsSkeleton } from "@/components/loading";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { json, request } from "@/lib/client";
import type { BoardProject } from "@/lib/board-data";
import { acceptable, inboxGroups, resumable, type InboxItem } from "@/lib/inbox";

export const Route = createFileRoute("/inbox")({
  head: () => ({ meta: [{ title: "Inbox · Sticks & Clay" }] }),
  component: InboxPage,
});

const message = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

function InboxPage() {
  const [projects, setProjects] = useState<BoardProject[] | null>(null);
  const [error, setError] = useState("");
  const [bulk, setBulk] = useState<"" | "accept" | "resume">("");
  const refresh = useCallback(async () => {
    const data = await request<{ projects: BoardProject[] }>("board");
    setProjects(data.projects);
    setError("");
  }, []);
  useEffect(() => {
    let active = true;
    const load = () => request<{ projects: BoardProject[] }>("board")
      .then((data) => { if (active) { setProjects(data.projects); setError(""); } })
      .catch((cause) => { if (active) setError(message(cause, "Could not load the inbox")); });
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  const groups = projects ? inboxGroups(projects) : null;
  // Run one request per item; stop at the first failure so the owner sees what is left.
  async function runAll(kind: "accept" | "resume", items: InboxItem[]) {
    setBulk(kind);
    setError("");
    try {
      for (const item of items) {
        if (item.kind === "batch") await request(`batches/${item.batch.id}/resume`, json({}));
        else if (item.kind === "version")
          await request(`models/${item.version.id}/${kind === "accept" ? "accept" : "retry"}`, json(kind === "accept" ? { accepted: true } : {}));
      }
    } catch (cause) {
      setError(message(cause, kind === "accept" ? "Could not accept every asset" : "Could not resume everything"));
    } finally {
      await refresh().catch(() => {});
      setBulk("");
    }
  }
  const toAccept = groups ? acceptable(groups.decide) : [];
  const toResume = groups ? resumable(groups.fix) : [];
  const nothing = groups && !groups.decide.length && !groups.fix.length && !groups.running.length;
  return (
    <main className="inbox-page">
      <section className="page-header">
        <div>
          <h1>Inbox</h1>
          {groups && !nothing && (
            <div className="page-meta">
              <span>{groups.decide.length} to decide</span>
              <span>{groups.fix.length} to fix</span>
              <span>{groups.running.length} running</span>
            </div>
          )}
        </div>
      </section>
      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>
            {error}{" "}
            <Button variant="ghost" size="sm" onClick={() => refresh().catch((cause) => setError(message(cause, "Could not load the inbox")))}>Retry</Button>
          </AlertDescription>
        </Alert>
      )}
      {!projects && !error && <CardsSkeleton label="Loading inbox" count={3} covers={false} />}
      {nothing && (
        <Empty className="empty">
          <EmptyHeader>
            <EmptyTitle>Nothing needs you</EmptyTitle>
            <EmptyDescription>Designs, visual targets and finished versions appear here when they wait for your decision.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent><Button variant="outline" asChild><Link to="/projects">Open projects</Link></Button></EmptyContent>
        </Empty>
      )}
      {groups && groups.decide.length > 0 && (
        <section className="inbox-section" aria-labelledby="inbox-decide">
          <div className="inbox-section-head">
            <div>
              <h2 id="inbox-decide">Decide</h2>
              <p className="muted">Designs, visual targets and finished versions waiting for you.</p>
            </div>
            {toAccept.length > 1 && (
              <Button variant="outline" disabled={!!bulk} onClick={() => void runAll("accept", toAccept)}>
                <Check size={16} /> {bulk === "accept" ? "Accepting…" : `Accept all ${toAccept.length} finished`}
              </Button>
            )}
          </div>
          <InboxList items={groups.decide} onRefresh={refresh} />
        </section>
      )}
      {groups && groups.fix.length > 0 && (
        <section className="inbox-section" aria-labelledby="inbox-fix">
          <div className="inbox-section-head">
            <div>
              <h2 id="inbox-fix">Fix</h2>
              <p className="muted">Generation stopped. Resume continues from the last saved step.</p>
            </div>
            {toResume.length > 1 && (
              <Button variant="outline" disabled={!!bulk} onClick={() => void runAll("resume", toResume)}>
                <Play size={16} /> {bulk === "resume" ? "Resuming…" : `Resume all ${toResume.length}`}
              </Button>
            )}
          </div>
          <InboxList items={groups.fix} onRefresh={refresh} />
        </section>
      )}
      {groups && groups.running.length > 0 && (
        <section className="inbox-section" aria-labelledby="inbox-running">
          <div className="inbox-section-head">
            <div>
              <h2 id="inbox-running">Running</h2>
              <p className="muted">Nothing to do yet. Each moves to Decide when it finishes.</p>
            </div>
          </div>
          <InboxList items={groups.running} onRefresh={refresh} />
        </section>
      )}
    </main>
  );
}
