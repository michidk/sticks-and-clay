import { Link, useRouterState } from "@tanstack/react-router";
import { Activity, Bot, KeyRound, Settings } from "lucide-react";

const sections = [
  {
    to: "/admin/settings",
    label: "General",
    description: "Timeouts and defaults",
    icon: Settings,
  },
  {
    to: "/admin/agents",
    label: "Agents",
    description: "AI models and prompts",
    icon: Bot,
  },
  {
    to: "/admin/mcp",
    label: "MCP server",
    description: "Assistant access",
    icon: KeyRound,
  },
  {
    to: "/admin/diagnostics",
    label: "Diagnostics",
    description: "Service health",
    icon: Activity,
  },
] as const;

export function AdminSidebar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar-heading">
        <h2>Settings</h2>
      </div>
      <nav className="admin-subnav" aria-label="Settings navigation">
        {sections.map(({ to, label, description, icon: Icon }) => {
          const active = pathname === to || pathname.startsWith(to + "/");

          return (
            <Link
              key={to}
              to={to}
              className="admin-subnav-link"
              aria-current={active ? (pathname === to ? "page" : "location") : undefined}
              data-current={active ? "true" : undefined}
            >
              <Icon aria-hidden="true" />
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
