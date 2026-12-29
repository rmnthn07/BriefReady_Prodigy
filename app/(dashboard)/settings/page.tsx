import type { Metadata } from "next";
import SettingsView from "@/components/views/SettingsView";
import { getCurrentBuilder } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Settings · BriefReady",
};

export default async function SettingsPage() {
  const builder = await getCurrentBuilder();

  return <SettingsView builder={builder} />;
}
