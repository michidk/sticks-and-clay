import { createFileRoute, redirect } from "@tanstack/react-router";

// The work queue moved to Activity; keep old links working.
export const Route = createFileRoute("/admin/queue/")({
  beforeLoad: () => {
    throw redirect({ to: "/activity" });
  },
});
