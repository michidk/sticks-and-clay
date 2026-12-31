import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { costSummary, request } from "@/lib/client";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

type ProjectUsage = {
  projectId: string;
  projectName: string;
  todayCost: number;
  todayRequests: number;
  weekCost: number;
  weekRequests: number;
  cost: number;
  requests: number;
  unpriced: number;
};

const windows = [
  { label: "Today", cost: "todayCost", requests: "todayRequests" },
  { label: "Last 7 days", cost: "weekCost", requests: "weekRequests" },
  { label: "All time", cost: "cost", requests: "requests" },
] as const;

const requestCount = (count: number) => `${count.toLocaleString()} ${count === 1 ? "request" : "requests"}`;

/** Estimated AI spending across every project, from recorded request costs. */
export function ActivityCost() {
  const [projects, setProjects] = useState<ProjectUsage[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    request<{ projects: ProjectUsage[] }>("usage")
      .then((result) => setProjects(result.projects))
      .catch((cause) => setError((cause as Error).message));
  }, []);
  if (error) return <p className="queue-empty">Cost estimates are unavailable: {error}</p>;
  if (!projects) return <Skeleton className="activity-cost-skeleton h-32 rounded-xl" />;
  const total = (key: keyof ProjectUsage) => projects.reduce((sum, project) => sum + Number(project[key]), 0);
  const unpriced = total("unpriced");

  return (
    <section className="activity-cost" aria-labelledby="activity-cost-heading">
      <div className="queue-section-heading">
        <h2 id="activity-cost-heading">Estimated cost</h2>
        <p>
          Estimates from recorded token usage and repository model prices, not provider invoices.
          {unpriced > 0 && ` ${requestCount(unpriced)} not yet priced.`}
        </p>
      </div>
      <div className="queue-summary activity-cost-summary">
        {windows.map((window) => (
          <div className="queue-stat" key={window.label}>
            <div>
              <strong>{costSummary(total(window.cost))}</strong>
              <span>{window.label} · {requestCount(total(window.requests))}</span>
            </div>
          </div>
        ))}
      </div>
      {projects.length > 0 && (
        <Card className="activity-cost-projects">
          <table>
            <caption className="sr-only">Estimated cost by project</caption>
            <thead>
              <tr>
                <th scope="col">Project</th>
                {windows.map((window) => <th scope="col" key={window.label}>{window.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => (
                <tr key={project.projectId}>
                  <th scope="row">
                    <Link to="/projects/$projectId" params={{ projectId: project.projectId }} search={{ tab: "activity" }}>
                      {project.projectName}
                    </Link>
                  </th>
                  {windows.map((window) => (
                    <td key={window.label} data-label={window.label}>
                      {costSummary(project[window.cost])}
                      <small>{requestCount(project[window.requests])}</small>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </section>
  );
}
