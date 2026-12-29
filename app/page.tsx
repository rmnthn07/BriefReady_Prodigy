import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, CheckCircle2, FileSearch, MessageSquareText, ShieldCheck } from "lucide-react";
import Logo from "@/components/Logo";

export const metadata: Metadata = {
  title: "BriefReady · Evidence-Backed Project Briefs",
  description:
    "Turn vague client requests into an evidence-backed project brief approved by both builder and client.",
};

const PILLARS = [
  {
    icon: FileSearch,
    title: "Evidence-backed requirements",
    description:
      "Every Confirmed or Unclear requirement carries a verbatim quote from the client's original request. Missing items stay out of scope until clarified.",
  },
  {
    icon: MessageSquareText,
    title: "Builder-directed clarification",
    description:
      "Choose what to ask, draft plain-language questions with AI or manually, and share a no-login portal link for client answers.",
  },
  {
    icon: ShieldCheck,
    title: "Mutual approval lock",
    description:
      "AI proposes changes from client answers, you accept or edit each one, and a brief becomes Final only when both sides approve the exact same version.",
  },
];

const STEPS = [
  { num: "01", label: "Paste request", detail: "Save the original client message once (read-only)." },
  { num: "02", label: "Clarify gaps", detail: "Send targeted questions via a private client link." },
  { num: "03", label: "Review changes", detail: "Accept, edit, or reject AI-proposed scope updates." },
  { num: "04", label: "Approve & export", detail: "Lock Final after mutual sign-off and export." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto max-w-[1160px] px-5 py-6 sm:px-8 sm:py-8">
        <div className="rounded-[32px] bg-frame p-6 shadow-card sm:p-10">
          {/* Top Navigation */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <Link href="/" className="flex items-center gap-2.5 text-[#1e3a5f]">
              <Logo size={36} />
              <span className="font-display text-[19px] font-semibold tracking-tight">
                BriefReady
              </span>
            </Link>

            <nav className="flex items-center gap-2.5">
              <Link
                href="/projects"
                className="rounded-full border border-line bg-white px-4 py-2 text-[13px] font-medium text-ink shadow-pill transition-colors hover:bg-tray"
              >
                Projects
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white shadow-pill transition-opacity hover:opacity-90"
              >
                Open Dashboard
                <ArrowRight size={14} />
              </Link>
            </nav>
          </header>

          {/* Hero */}
          <main className="mt-12 sm:mt-16">
            <div className="max-w-[740px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-forest shadow-pill">
                <CheckCircle2 size={13} />
                From vague request to signed-off scope
              </span>

              <h1 className="mt-5 font-display text-[36px] font-semibold leading-[1.1] tracking-tight text-ink sm:text-[50px]">
                Turn messy client messages into mutually approved project briefs.
              </h1>

              <p className="mt-5 max-w-[620px] text-[15px] leading-relaxed text-[#4f4f4a] sm:text-[17px]">
                BriefReady extracts requirements with verbatim quotes, helps you clarify what is
                unclear or missing through a no-login client portal, and locks the final brief only
                when both builder and client approve the exact same version.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-[14px] font-semibold text-white shadow-pill transition-opacity hover:opacity-90"
                >
                  Open Dashboard
                  <ArrowRight size={16} />
                </Link>
                <Link
                  href="/projects?new=1"
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-6 py-3 text-[14px] font-semibold text-ink shadow-pill transition-colors hover:bg-tray"
                >
                  New Project
                </Link>
              </div>
            </div>

            {/* Three Core Differentiators */}
            <section
              aria-label="Core capabilities"
              className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3"
            >
              {PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="rounded-3xl border border-line bg-white p-6 shadow-card"
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-tray text-forest">
                      <Icon size={18} />
                    </span>
                    <h2 className="mt-4 text-[16px] font-semibold text-ink">
                      {pillar.title}
                    </h2>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#5e5e58]">
                      {pillar.description}
                    </p>
                  </div>
                );
              })}
            </section>

            {/* 4-Step Workflow */}
            <section
              aria-label="Workflow"
              className="mt-8 rounded-3xl border border-line bg-tray/80 p-6"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {STEPS.map((step) => (
                  <div key={step.num} className="flex items-start gap-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">
                      {step.num}
                    </span>
                    <div>
                      <div className="text-[13px] font-semibold text-ink">
                        {step.label}
                      </div>
                      <p className="mt-0.5 text-[12px] leading-snug text-[#5e5e58]">
                        {step.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
