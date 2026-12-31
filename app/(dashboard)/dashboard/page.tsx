import type { Metadata } from "next";
import OverviewView from "@/components/views/OverviewView";
import { getCurrentBuilder } from "@/lib/auth/session";
import { getDashboardOverviewStats } from "@/lib/db";

export const metadata: Metadata = {
  title: "Dashboard · BriefReady",
};

export default async function DashboardPage() {
  const builder = await getCurrentBuilder();

  let stats: Awaited<ReturnType<typeof getDashboardOverviewStats>> | null =
    null;
  let error: string | null = null;

  if (builder.id) {
    try {
      stats = await getDashboardOverviewStats(builder.id);
    } catch (err) {
      console.error("DashboardPage load error:", err);
      error = "Unable to load dashboard overview right now.";
    }
  } else {
    stats = {
      activeProjectsCount: 0,
      thisMonthCreatedCount: 0,
      lastMonthCreatedCount: 0,
      awaitingClientCount: 0,
      needsActionCount: 0,
      stageCounts: {
        draft: 0,
        clarifying: 0,
        reconciling: 0,
        updated: 0,
        finalised: 0,
      },
      requirementCounts: {
        confirmed: 0,
        vague: 0,
        unclear: 0,
        missing: 0,
      },
      recentEvents: [],
      attentionProjects: [],
    };
  }

  return <OverviewView stats={stats} error={error} />;
}
