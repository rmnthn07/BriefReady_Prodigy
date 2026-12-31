"use client";
import { useMemo, useState } from "react";
import { TransitionLink as Link } from "@/components/TransitionProvider";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
} from "lucide-react";
import Card from "@/components/ui/Card";
import type { BuilderApprovalItem, FinalBriefStatus } from "@/lib/db";
import { cn } from "@/lib/cn";

type FilterStatus = Exclude<FinalBriefStatus, "superseded">;

const STATUS_META: Array<{
  value: FilterStatus;
  label: string;
  chipClass: string;
}> = [
  { value: "draft", label: "Draft", chipClass: "bg-tray text-muted" },
  { value: "shared", label: "Shared", chipClass: "bg-[#dcebf7] text-[#1e5a8a]" },
  {
    value: "awaiting_client",
    label: "Awaiting client",
    chipClass: "bg-sand/60 text-ink",
  },
  {
    value: "changes_requested",
    label: "Changes requested",
    chipClass: "bg-[#f6dfdc] text-[#b4503e]",
  },
  {
    value: "rejected",
    label: "Rejected",
    chipClass: "bg-[#f6dfdc] text-[#b4503e]",
  },
  {
    value: "final",
    label: "Final",
    chipClass: "bg-[#dff0e4] text-[#2f7a4d]",
  },
];

const STATUS_LOOKUP = Object.fromEntries(
  STATUS_META.map((s) => [s.value, s])
) as Record<FilterStatus, (typeof STATUS_META)[number]>;

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ApprovalIndicator({
  approvedAt,
  detail,
}: {
  approvedAt: string | null;
  detail?: string | null;
}) {
  if (approvedAt) {
    return (
      <span
        title={detail ? `${detail} · ${formatDate(approvedAt)}` : formatDate(approvedAt)}
        className="inline-flex items-center gap-1 rounded-full bg-[#dff0e4] px-2.5 py-1 text-[10px] font-medium text-[#2f7a4d]"
      >
        <CheckCircle2 size={11} />
        Approved
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-tray px-2.5 py-1 text-[10px] font-medium text-muted">
      <Clock size={11} />
      Pending
    </span>
  );
}

export default function ApprovalsView({
  items,
  error = null,
}: {
  items: BuilderApprovalItem[];
  error?: string | null;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<FilterStatus | "all">("all");

  const counts = useMemo(() => {
    const map: Record<FilterStatus, number> = {
      draft: 0,
      shared: 0,
      awaiting_client: 0,
      changes_requested: 0,
      rejected: 0,
      final: 0,
    };
    for (const item of items) {
      if (item.status !== "superseded") {
        map[item.status] += 1;
      }
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((item) => item.status === filter);
  }, [items, filter]);

  if (error) {
    return (
      <Card className="flex items-center justify-between p-6 text-[12px]">
        <span className="text-[#b4503e]">{error}</span>
        <button
          type="button"
          onClick={() => router.refresh()}
          className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-medium hover:bg-tray"
        >
          Retry
        </button>
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-3">
        <div className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible lg:pb-0">
          {STATUS_META.map((s) => {
            const active = filter === s.value;
            return (
              <button
                key={s.value}
                type="button"
                onClick={() => setFilter(active ? "all" : s.value)}
                aria-pressed={active}
                className={cn(
                  "flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors lg:min-h-0 lg:px-3 lg:text-[11px]",
                  active
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-white text-ink hover:bg-tray"
                )}
              >
                <span>{s.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px]",
                    active ? "bg-white/20 text-white" : s.chipClass
                  )}
                >
                  {counts[s.value]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="text-[11px] text-muted">
          {filtered.length} {filtered.length === 1 ? "brief" : "briefs"} shown
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-muted shadow-pill">
            <KeyRound size={18} />
          </span>
          <p className="mt-3 text-[14px] font-semibold">
            {filter === "all"
              ? "No final briefs yet"
              : `No briefs in ${STATUS_LOOKUP[filter].label}`}
          </p>
          <p className="mt-1 max-w-sm text-[12px] text-muted">
            {filter === "all"
              ? "Once you draft a Final Brief in a project workspace, mutual approval status appears here."
              : "Click the active status chip again to show all briefs."}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile compact approval cards (< 768px) */}
          <ul className="mt-4 divide-y divide-line md:hidden">
            {filtered.map((row) => {
              const statusInfo =
                row.status !== "superseded"
                  ? STATUS_LOOKUP[row.status]
                  : { label: "Superseded", chipClass: "bg-tray text-muted" };
              const isFinal = row.status === "final";

              return (
                <li key={row.id} className="space-y-3 py-4">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/projects/${row.project_id}`}
                        className="text-[14px] font-semibold text-ink"
                      >
                        {row.project_name}{" "}
                        <span className="font-normal text-muted">v{row.version}</span>
                      </Link>
                      <div className="mt-0.5 text-[12px] text-muted">
                        {row.client_name
                          ? row.client_company
                            ? `${row.client_name} · ${row.client_company}`
                            : row.client_name
                          : "No client"}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium",
                        statusInfo.chipClass
                      )}
                    >
                      {statusInfo.label}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-muted">Builder:</span>
                    <ApprovalIndicator approvedAt={row.builder_approved_at} />
                    <span className="ml-1 text-muted">Client:</span>
                    <ApprovalIndicator
                      approvedAt={row.client_approved_at}
                      detail={row.client_approver_name}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      href={`/projects/${row.project_id}`}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 text-[13px] font-semibold text-white"
                    >
                      Open
                      <ArrowUpRight size={14} />
                    </Link>
                    {isFinal && (
                      <>
                        <a
                          href={`/api/projects/${row.project_id}/final/export?format=md`}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-white px-3.5 text-[12px] font-medium text-ink"
                        >
                          <Download size={13} />
                          MD
                        </a>
                        <a
                          href={`/api/projects/${row.project_id}/final/export?format=pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-line bg-white px-3.5 text-[12px] font-medium text-ink"
                        >
                          <Download size={13} />
                          PDF
                        </a>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Tablet/Desktop table (>= 768px) */}
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] text-muted">
                <tr className="border-b border-line">
                  <th className="pb-2 font-medium">Project</th>
                  <th className="pb-2 font-medium">Version</th>
                  <th className="pb-2 font-medium">Client</th>
                  <th className="pb-2 font-medium">Status</th>
                  <th className="pb-2 font-medium">Builder approved</th>
                  <th className="pb-2 font-medium">Client approved</th>
                  <th className="pb-2 font-medium">Shared</th>
                  <th className="pb-2 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const statusInfo =
                    row.status !== "superseded"
                      ? STATUS_LOOKUP[row.status]
                      : { label: "Superseded", chipClass: "bg-tray text-muted" };
                  const isFinal = row.status === "final";

                  return (
                    <tr
                      key={row.id}
                      className="border-b border-line/70 transition-colors last:border-0 hover:bg-tray/60"
                    >
                      <td className="py-3 pr-4">
                        <Link
                          href={`/projects/${row.project_id}`}
                          className="font-semibold text-ink hover:underline"
                        >
                          {row.project_name}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-ink">
                        v{row.version}
                      </td>
                      <td className="py-3 pr-4">
                        {row.client_name ? (
                          <div>
                            <div className="font-medium text-ink">
                              {row.client_name}
                            </div>
                            {row.client_company ? (
                              <div className="text-[10px] text-muted">
                                {row.client_company}
                              </div>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-muted">No client</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-1 text-[10px] font-medium",
                            statusInfo.chipClass
                          )}
                        >
                          {statusInfo.label}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <ApprovalIndicator approvedAt={row.builder_approved_at} />
                      </td>
                      <td className="py-3 pr-4">
                        <ApprovalIndicator
                          approvedAt={row.client_approved_at}
                          detail={row.client_approver_name}
                        />
                      </td>
                      <td className="py-3 pr-4 text-muted">
                        {formatDate(row.shared_at)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isFinal ? (
                            <>
                              <a
                                href={`/api/projects/${row.project_id}/final/export?format=md`}
                                className="inline-flex items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-1.5 text-[11px] font-medium text-ink hover:bg-tray"
                              >
                                <Download size={11} />
                                MD
                              </a>
                              <a
                                href={`/api/projects/${row.project_id}/final/export?format=pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-1.5 text-[11px] font-medium text-ink hover:bg-tray"
                              >
                                <Download size={11} />
                                PDF
                              </a>
                            </>
                          ) : null}
                          <Link
                            href={`/projects/${row.project_id}`}
                            className="inline-flex items-center gap-1 rounded-xl bg-ink px-3 py-1.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
                          >
                            Open
                            <ArrowUpRight size={12} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
