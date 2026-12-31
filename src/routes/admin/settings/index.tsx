import { createFileRoute } from "@tanstack/react-router";
import { SettingsForm } from "./-components/settings-form";

export const Route = createFileRoute("/admin/settings/")({
  component: SettingsPage,
});

function SettingsPage() {
  return (
    <div className="admin-page">
      <section className="page-header">
        <div>
          <h1>General settings</h1>
          <p className="lede">
            Timeouts and defaults for new generation work.
          </p>
        </div>
      </section>
      <SettingsForm />
    </div>
  );
}
