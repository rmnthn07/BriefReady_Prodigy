"use client";
import Card from "@/components/ui/Card";
import { AnimatedThemeToggler } from "@/components/ui/animated-theme-toggler";
import type { CurrentBuilder } from "@/lib/auth/session";

export default function SettingsView({
  builder,
}: {
  builder: CurrentBuilder;
}) {
  return (
    <Card className="max-w-xl space-y-4 p-5 lg:p-6">
      <div className="space-y-2">
        <h2 className="text-[15px] font-semibold text-ink">Workspace</h2>
        <p className="text-[13px] leading-relaxed text-muted lg:text-[12px]">
          BriefReady uses an anonymous, browser-scoped workspace. No account,
          email, or password is required.
        </p>
        <p className="text-[13px] leading-relaxed text-muted lg:text-[12px]">
          Your projects stay private to this browser cookie and persist across
          restarts. When you approve a final brief, you will be asked for your
          name to record it in the approval log.
        </p>
        <div className="pt-1 text-[12px] text-muted lg:text-[11px]">
          Status:{" "}
          <span className="font-medium text-ink">
            {builder.id
              ? "Active workspace"
              : "Empty workspace (created when you add your first project)"}
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-line pt-4">
        <div>
          <div className="text-[13px] font-semibold text-ink">Appearance</div>
          <div className="text-[11px] text-muted">Switch between light and dark mode</div>
        </div>
        <AnimatedThemeToggler className="h-11 w-11 border border-line bg-tray" />
      </div>
    </Card>
  );
}
