"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Card from "@/components/ui/Card";
import type { CurrentBuilder } from "@/lib/auth/session";

export default function SettingsView({
  builder,
}: {
  builder: CurrentBuilder;
}) {
  const router = useRouter();

  const [displayName, setDisplayName] = useState(builder.display_name);
  const [email, setEmail] = useState(builder.email);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (profileBusy) return;
    setProfileBusy(true);
    setProfileMsg(null);
    setProfileErr(null);

    try {
      const res = await fetch("/api/settings/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setProfileErr(data.error ?? "Unable to save profile.");
        return;
      }
      setProfileMsg("Profile updated");
      router.refresh();
    } catch {
      setProfileErr("Network error while saving profile.");
    } finally {
      setProfileBusy(false);
    }
  }

  return (
    <Card className="max-w-xl p-6">
      <form onSubmit={handleSaveProfile} className="space-y-3.5">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">Profile</h2>
          <p className="text-[11px] text-muted">
            Your builder name and sign-in email.
          </p>
        </div>

        <label className="block">
          <span className="text-[11px] font-medium text-muted">
            Display name
          </span>
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none focus:border-forest focus:bg-white"
          />
        </label>

        <label className="block">
          <span className="text-[11px] font-medium text-muted">Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none focus:border-forest focus:bg-white"
          />
        </label>

        {profileErr ? (
          <p className="text-[11px] font-medium text-[#b4503e]">{profileErr}</p>
        ) : profileMsg ? (
          <p className="text-[11px] font-medium text-[#2f7a4d]">{profileMsg}</p>
        ) : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={profileBusy}
            className="rounded-xl bg-ink px-4 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {profileBusy ? "Saving..." : "Save profile"}
          </button>
        </div>
      </form>
    </Card>
  );
}
