"use client";
import Card from "@/components/ui/Card";
import type { CurrentBuilder } from "@/lib/auth/session";

export default function SettingsView({
  builder,
}: {
  builder: CurrentBuilder;
}) {
  return (
    <Card className="max-w-xl space-y-2 p-6">
      <h2 className="text-[15px] font-semibold text-ink">Workspace</h2>
      <p className="text-[12px] leading-relaxed text-muted">
        BriefReady uses an anonymous, browser-scoped workspace. No account,
        email, or password is required.
      </p>
      <p className="text-[12px] leading-relaxed text-muted">
        Your projects stay private to this browser cookie and persist across
        restarts. When you approve a final brief, you will be asked for your
        name to record it in the approval log.
      </p>
      <div className="pt-2 text-[11px] text-muted">
        Status:{" "}
        <span className="font-medium text-ink">
          {builder.id ? "Active workspace" : "Empty workspace (created when you add your first project)"}
        </span>
      </div>
    </Card>
  );
}
