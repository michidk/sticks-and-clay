import { createFileRoute, redirect } from "@tanstack/react-router";

// The five-column board became the Inbox; keep old links working.
export const Route = createFileRoute("/board")({
  beforeLoad: () => { throw redirect({ to: "/inbox", replace: true }); },
});
