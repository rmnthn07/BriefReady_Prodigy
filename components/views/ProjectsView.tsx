"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TransitionLink as Link, useTransition } from "@/components/TransitionProvider";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  FolderKanban,
  GitPullRequest,
  HelpCircle,
  ListFilter,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import Card from "@/components/ui/Card";
import type {
  BuilderDashboardClientRow,
  BuilderDashboardProjectRow,
  ProjectStatus,
} from "@/lib/db";
import { cn } from "@/lib/cn";

type TabValue = "all" | ProjectStatus;
type SortValue = "newest" | "oldest" | "pending" | "name";

const TABS: { value: TabValue; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "clarifying", label: "Clarifying" },
  { value: "reconciling", label: "Reconciling" },
  { value: "updated", label: "Updated" },
  { value: "finalised", label: "Finalised" },
];

const STAGE_LABEL: Record<ProjectStatus, string> = {
  draft: "Draft",
  clarifying: "Clarifying",
  reconciling: "Reconciling",
  updated: "Updated",
  finalised: "Finalised",
};

function getInitials(name: string | null): string {
  if (!name?.trim()) return "—";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function needsAction(p: BuilderDashboardProjectRow): boolean {
  return (
    Number(p.pending_changes) > 0 ||
    p.active_brief_status === "changes_requested" ||
    p.active_brief_status === "rejected"
  );
}

export default function ProjectsView({
  initialProjects,
  clients,
  initialError = null,
  initialOpenNew = false,
}: {
  initialProjects: BuilderDashboardProjectRow[];
  clients: BuilderDashboardClientRow[];
  initialError?: string | null;
  initialOpenNew?: boolean;
}) {
  const router = useRouter();
  const { go } = useTransition();
  const [projects, setProjects] =
    useState<BuilderDashboardProjectRow[]>(initialProjects);
  const [tab, setTab] = useState<TabValue>("all");
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("all");
  const [sort, setSort] = useState<SortValue>("newest");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  // New project modal
  const [modalOpen, setModalOpen] = useState(initialOpenNew);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BuilderDashboardProjectRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [projName, setProjName] = useState("");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [addingClient, setAddingClient] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [newClientCompany, setNewClientCompany] = useState("");
  const [originalRequest, setOriginalRequest] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const reloadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/projects");
      const data = (await res.json().catch(() => ({}))) as {
        projects?: BuilderDashboardProjectRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Unable to load projects.");
        return;
      }
      setProjects(data.projects ?? []);
    } catch {
      setError("Network error while loading projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deleteTarget && !deleting) setDeleteTarget(null);
        else if (modalOpen) setModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, deleteTarget, deleting]);

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/projects/${deleteTarget.project_id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setDeleteError(data.error ?? "Unable to delete project.");
        return;
      }
      setProjects((prev) =>
        prev.filter((p) => p.project_id !== deleteTarget.project_id)
      );
      setDeleteTarget(null);
      router.refresh();
    } catch {
      setDeleteError("Network error while deleting project.");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (tab !== "all" && p.project_status !== tab) return false;
      if (clientFilter !== "all" && p.client_id !== clientFilter) return false;
      if (q) {
        const hay = [p.name, p.client_name ?? "", p.client_company ?? ""]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sort) {
        case "oldest":
          return (
            new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime()
          );
        case "pending":
          return (
            Number(b.pending_changes) +
            Number(b.vague_count ?? 0) +
            Number(b.unclear_count) +
            Number(b.missing_count) -
            (Number(a.pending_changes) +
              Number(a.vague_count ?? 0) +
              Number(a.unclear_count) +
              Number(a.missing_count))
          );
        case "name":
          return a.name.localeCompare(b.name);
        case "newest":
        default:
          return (
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
          );
      }
    });
  }, [projects, tab, clientFilter, search, sort]);

  const actionCount = useMemo(
    () => filtered.filter(needsAction).length,
    [filtered]
  );

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setCreateError(null);

    try {
      const payload = {
        name: projName,
        originalRequest,
        ...(addingClient
          ? {
              newClient: {
                name: newClientName,
                email: newClientEmail,
                company: newClientCompany,
              },
            }
          : { clientId: selectedClientId || null }),
      };

      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        project?: { id: string };
        error?: string;
      };

      if (!res.ok || !data.project) {
        setCreateError(data.error ?? "Unable to create project.");
        setCreating(false);
        return;
      }

      setModalOpen(false);
      go(`/projects/${data.project.id}`);
    } catch {
      setCreateError("Network error while creating project.");
      setCreating(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-3.5 sm:p-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:gap-3">
          {/* Single horizontal scrollable stage tabs on mobile */}
          <div className="no-scrollbar relative flex flex-nowrap overflow-x-auto rounded-2xl bg-tray p-1 lg:flex-wrap lg:overflow-visible">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTab(t.value)}
                className={cn(
                  "relative z-10 min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-[12px] font-medium transition-colors lg:min-h-0",
                  tab === t.value
                    ? "text-ink"
                    : "text-muted hover:text-ink"
                )}
              >
                {tab === t.value ? (
                  <motion.span
                    layoutId="project-tab"
                    className="absolute inset-0 -z-10 rounded-xl bg-white shadow-pill dark:bg-[#3c3c37]"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                ) : null}
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 lg:min-w-[200px] lg:flex-1">
            <div className="flex min-h-[44px] flex-1 items-center gap-2 rounded-2xl bg-tray px-4 py-2 text-[12px] lg:min-h-0 lg:py-2.5">
              <Search size={15} className="shrink-0 text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Project or client name"
                aria-label="Project or client name"
                className="w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-muted lg:text-[12px]"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="grid h-8 w-8 shrink-0 place-items-center text-muted hover:text-ink"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>

            {/* Compact mobile Filter button (< 1024px) */}
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              aria-label="Filter and sort projects"
              className="relative flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl border border-line bg-white px-3.5 text-[12px] font-medium text-ink lg:hidden"
            >
              <ListFilter size={15} className="text-muted" />
              <span>Filter</span>
              {(clientFilter !== "all" || sort !== "newest") && (
                <span className="h-2 w-2 rounded-full bg-[#d9815f]" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setModalOpen(true);
            }}
            className="hidden items-center gap-2 rounded-2xl bg-ink px-5 py-3 text-[12px] font-semibold text-white transition-transform active:scale-95 lg:flex"
          >
            <Plus size={14} /> New project
          </button>
        </div>

        {/* Desktop inline filter row (>= 1024px) */}
        <div className="mt-3 hidden flex-wrap items-center gap-2 lg:flex">
          <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium transition-colors hover:bg-tray">
            <Users size={13} className="text-muted" />
            <select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              aria-label="Filter by client"
              className="bg-transparent text-[12px] font-medium text-ink outline-none"
            >
              <option value="all">All clients</option>
              {clients.map((c) => (
                <option key={c.client_id} value={c.client_id}>
                  {c.name}
                  {c.company ? ` (${c.company})` : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-[12px] font-medium transition-colors hover:bg-tray">
            <ListFilter size={13} className="text-muted" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortValue)}
              aria-label="Sort projects"
              className="bg-transparent text-[12px] font-medium text-ink outline-none"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="pending">Most open items</option>
              <option value="name">Name A–Z</option>
            </select>
          </label>

          <div className="ml-auto text-[12px] text-muted">
            <b className="text-ink">{filtered.length}</b>{" "}
            {filtered.length === 1 ? "project" : "projects"} ·{" "}
            <b className="text-ink">{actionCount}</b> need action
          </div>
        </div>

        {/* Mobile compact summary count */}
        <div className="mt-2.5 flex items-center justify-between px-1 text-[11px] text-muted lg:hidden">
          <span>
            <b className="text-ink">{filtered.length}</b>{" "}
            {filtered.length === 1 ? "project" : "projects"} ·{" "}
            <b className="text-ink">{actionCount}</b> need action
          </span>
          {(clientFilter !== "all" || sort !== "newest") && (
            <button
              type="button"
              onClick={() => {
                setClientFilter("all");
                setSort("newest");
              }}
              className="font-medium text-ink underline underline-offset-2"
            >
              Reset
            </button>
          )}
        </div>
      </Card>

      {loading ? (
        <div
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5"
          aria-busy="true"
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <Card key={i} className="p-2.5">
              <div className="h-[118px] animate-pulse rounded-[20px] bg-tray" />
              <div className="space-y-2 px-1.5 pb-1 pt-3">
                <div className="h-4 w-3/4 animate-pulse rounded bg-tray" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-tray" />
              </div>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card className="flex items-center justify-between p-5 text-[12px]">
          <span className="text-[#b4503e]">{error}</span>
          <button
            type="button"
            onClick={reloadProjects}
            className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-medium hover:bg-tray"
          >
            Retry
          </button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center px-6 py-14 text-center">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-tray text-muted">
            <FolderKanban size={18} />
          </span>
          <p className="mt-3 text-[14px] font-semibold">
            {search || tab !== "all" || clientFilter !== "all"
              ? "No matching projects"
              : "No projects yet"}
          </p>
          <p className="mt-1 max-w-sm text-[12px] text-muted">
            {search || tab !== "all" || clientFilter !== "all"
              ? "Try clearing your search or switching stage filters."
              : "Paste a client request to start your first evidence-backed brief."}
          </p>
          {!search && tab === "all" && clientFilter === "all" ? (
            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setModalOpen(true);
              }}
              className="mt-4 flex items-center gap-1.5 rounded-2xl bg-ink px-4 py-2.5 text-[12px] font-semibold text-white"
            >
              <Plus size={14} /> New project
            </button>
          ) : null}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {filtered.map((p) => {
            const confirmed = Number(p.confirmed_count ?? 0);
            const vague = Number(p.vague_count ?? 0);
            const unclear = Number(p.unclear_count ?? 0);
            const missing = Number(p.missing_count ?? 0);
            const total = confirmed + vague + unclear + missing;
            const cPct = total > 0 ? (confirmed / total) * 100 : 0;
            const vPct = total > 0 ? (vague / total) * 100 : 0;
            const uPct = total > 0 ? (unclear / total) * 100 : 0;
            const mPct = total > 0 ? (missing / total) * 100 : 0;

            const clientLine = p.client_name
              ? p.client_company
                ? `${p.client_name} · ${p.client_company}`
                : p.client_name
              : "No client assigned";

            return (
              <motion.div
                key={p.project_id}
                whileHover={{ y: -4 }}
                transition={{ type: "spring", stiffness: 380, damping: 26 }}
              >
                <Link href={`/projects/${p.project_id}`} className="block">
                  <Card className="p-2.5">
                    <div className="relative flex h-[118px] flex-col justify-between overflow-hidden rounded-[20px] bg-tray p-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="w-fit rounded-full bg-white/85 px-2.5 py-1 text-[10px] font-medium text-ink backdrop-blur">
                          {STAGE_LABEL[p.project_status]}
                        </span>
                        <button
                          type="button"
                          aria-label={`Delete ${p.name}`}
                          title="Delete project"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setDeleteError(null);
                            setDeleteTarget(p);
                          }}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/80 text-muted backdrop-blur transition-colors hover:bg-[#f6dfdc] hover:text-[#b4503e]"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between text-[10px] text-muted">
                          {total > 0 ? (
                            <>
                              <span>{confirmed} confirmed</span>
                              <span>
                                {vague > 0 ? `${vague} vague · ` : ""}{unclear} unclear · {missing} missing
                              </span>
                            </>
                          ) : (
                            <span>Awaiting analysis</span>
                          )}
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-line">
                          {total > 0 ? (
                            <>
                              {cPct > 0 ? (
                                <div
                                  className="h-full bg-[#86bd96]"
                                  style={{ width: `${cPct}%` }}
                                />
                              ) : null}
                              {vPct > 0 ? (
                                <div
                                  className="h-full bg-[#9c82c9]"
                                  style={{ width: `${vPct}%` }}
                                />
                              ) : null}
                              {uPct > 0 ? (
                                <div
                                  className="h-full bg-sand"
                                  style={{ width: `${uPct}%` }}
                                />
                              ) : null}
                              {mPct > 0 ? (
                                <div
                                  className="h-full bg-[#e6a49a]"
                                  style={{ width: `${mPct}%` }}
                                />
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="px-1.5 pb-1 pt-3">
                      <div className="truncate text-[13.5px] font-semibold leading-snug text-ink">
                        {p.name}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-muted">
                        {clientLine}
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[10px] text-muted">
                        <div className="flex items-center gap-2.5">
                          <span
                            title="Unclear requirements"
                            className="flex items-center gap-1"
                          >
                            <HelpCircle size={11} />
                            {unclear}
                          </span>
                          <span
                            title="Missing requirements"
                            className="flex items-center gap-1"
                          >
                            <AlertCircle size={11} />
                            {missing}
                          </span>
                          <span
                            title="Pending change proposals"
                            className="flex items-center gap-1"
                          >
                            <GitPullRequest size={11} />
                            {p.pending_changes}
                          </span>
                        </div>
                        <span
                          title={p.client_name ?? "No client"}
                          className="grid h-5 w-5 place-items-center rounded-full bg-forest text-[9px] font-semibold text-white"
                        >
                          {getInitials(p.client_name)}
                        </span>
                      </div>
                    </div>
                  </Card>
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Mobile thumb-reachable New Project primary action (< 1024px) */}
      <button
        type="button"
        onClick={() => {
          setCreateError(null);
          setModalOpen(true);
        }}
        className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-white shadow-card active:scale-95 lg:hidden"
      >
        <Plus size={16} />
        New project
      </button>

      {/* Mobile Filter & Sort Bottom Sheet (< 1024px) */}
      <AnimatePresence>
        {deleteTarget ? (
          <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!deleting) setDeleteTarget(null);
              }}
              className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]"
            />
            <motion.div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-project-title"
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="relative z-10 w-full max-w-[420px] rounded-t-[28px] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 shadow-card sm:rounded-[28px] sm:p-6"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted/40 sm:hidden" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="delete-project-title"
                    className="text-[17px] font-semibold text-ink"
                  >
                    Delete project?
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                    <span className="font-medium text-ink">{deleteTarget.name}</span>{" "}
                    will be removed from your dashboard and any active client link
                    will stop working.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  aria-label="Close"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-muted hover:bg-tray sm:h-8 sm:w-8"
                >
                  <X size={15} />
                </button>
              </div>

              {deleteError ? (
                <p role="alert" className="mt-3 text-[12px] font-medium text-[#b4503e]">
                  {deleteError}
                </p>
              ) : null}

              <div className="mt-5 flex items-center gap-2.5 sm:justify-end">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-line px-4 py-2 text-[13px] font-medium text-ink hover:bg-tray disabled:opacity-50 sm:min-h-0 sm:flex-none sm:text-[12px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#b4503e] px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:flex-none sm:text-[12px]"
                >
                  <Trash2 size={13} />
                  {deleting ? "Deleting..." : "Delete project"}
                </button>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Mobile Filter & Sort Bottom Sheet (< 1024px) */}
      <AnimatePresence>
        {filtersOpen ? (
          <div className="fixed inset-0 z-[75] flex items-end lg:hidden">
            <motion.button
              type="button"
              aria-label="Close filters"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setFiltersOpen(false)}
              className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Filter and sort projects"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="relative z-10 w-full rounded-t-[28px] border-t border-line bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-card"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted/40" />
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-[16px] font-semibold text-ink">Filter &amp; sort</h2>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setFiltersOpen(false)}
                  className="grid h-11 w-11 place-items-center rounded-full border border-line text-muted"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="space-y-4">
                <label className="block">
                  <span className="text-[12px] font-medium text-muted">Client</span>
                  <select
                    value={clientFilter}
                    onChange={(e) => setClientFilter(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-tray/50 px-3.5 text-[16px] text-ink outline-none focus:border-forest"
                  >
                    <option value="all">All clients</option>
                    {clients.map((c) => (
                      <option key={c.client_id} value={c.client_id}>
                        {c.name}
                        {c.company ? ` (${c.company})` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-[12px] font-medium text-muted">Sort by</span>
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortValue)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-tray/50 px-3.5 text-[16px] text-ink outline-none focus:border-forest"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="pending">Most open items</option>
                    <option value="name">Name A–Z</option>
                  </select>
                </label>
                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setClientFilter("all");
                      setSort("newest");
                    }}
                    className="min-h-[44px] flex-1 rounded-xl border border-line text-[13px] font-medium text-ink"
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="min-h-[44px] flex-1 rounded-xl bg-ink text-[13px] font-semibold text-white"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* New Project Modal (bottom sheet on mobile, centered modal on desktop) */}
      <AnimatePresence>
        {modalOpen ? (
          <div className="fixed inset-0 z-[75] flex items-end justify-center sm:items-center sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.22 }}
              className="relative z-10 flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[28px] bg-white shadow-card sm:rounded-[28px]"
            >
              <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-muted/40 sm:hidden" />
              <div className="flex shrink-0 items-start justify-between border-b border-line px-5 pb-3.5 pt-3 sm:p-6 sm:pb-4">
                <div>
                  <h2 className="text-[18px] font-semibold text-ink">
                    New project
                  </h2>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Paste the original client request. It is stored once and
                    never modified.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line text-muted hover:bg-tray hover:text-ink sm:h-8 sm:w-8"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreateProject} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
                  <label className="block">
                    <span className="text-[12px] font-medium text-muted sm:text-[11px]">
                      Project name *
                    </span>
                    <input
                      type="text"
                      required
                      value={projName}
                      onChange={(e) => setProjName(e.target.value)}
                      placeholder="Threadline e-commerce site"
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-tray/50 px-3.5 py-2 text-[16px] text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-forest focus:bg-white sm:min-h-0 sm:px-3 sm:text-[12px]"
                    />
                  </label>

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-muted sm:text-[11px]">
                        Client
                      </span>
                      <button
                        type="button"
                        onClick={() => setAddingClient((v) => !v)}
                        className="flex min-h-[36px] items-center gap-1 px-1 text-[12px] font-medium text-forest hover:underline sm:min-h-0 sm:text-[11px]"
                      >
                        <UserPlus size={12} />
                        {addingClient ? "Select existing" : "Add new client"}
                      </button>
                    </div>

                    {addingClient ? (
                      <div className="mt-1.5 space-y-2 rounded-2xl border border-line bg-tray/40 p-3">
                        <input
                          type="text"
                          required
                          value={newClientName}
                          onChange={(e) => setNewClientName(e.target.value)}
                          placeholder="Client name *"
                          className="min-h-[44px] w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[16px] text-ink outline-none focus:border-forest sm:min-h-0 sm:px-3 sm:text-[12px]"
                        />
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="email"
                            value={newClientEmail}
                            onChange={(e) => setNewClientEmail(e.target.value)}
                            placeholder="Email (optional)"
                            className="min-h-[44px] w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[16px] text-ink outline-none focus:border-forest sm:min-h-0 sm:px-3 sm:text-[12px]"
                          />
                          <input
                            type="text"
                            value={newClientCompany}
                            onChange={(e) => setNewClientCompany(e.target.value)}
                            placeholder="Company (optional)"
                            className="min-h-[44px] w-full rounded-xl border border-line bg-white px-3.5 py-2 text-[16px] text-ink outline-none focus:border-forest sm:min-h-0 sm:px-3 sm:text-[12px]"
                          />
                        </div>
                      </div>
                    ) : (
                      <select
                        value={selectedClientId}
                        onChange={(e) => setSelectedClientId(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-tray/50 px-3.5 py-2 text-[16px] text-ink outline-none focus:border-forest focus:bg-white sm:min-h-0 sm:px-3 sm:text-[12px]"
                      >
                        <option value="">No client assigned yet</option>
                        {clients.map((c) => (
                          <option key={c.client_id} value={c.client_id}>
                            {c.name}
                            {c.company ? ` (${c.company})` : ""}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <label className="block">
                    <span className="text-[12px] font-medium text-muted sm:text-[11px]">
                      Pasted client request *
                    </span>
                    <textarea
                      required
                      rows={5}
                      value={originalRequest}
                      onChange={(e) => setOriginalRequest(e.target.value)}
                      placeholder="Paste the client's email, message, or notes verbatim..."
                      className="mt-1.5 w-full resize-none rounded-xl border border-line bg-tray/50 px-3.5 py-2.5 text-[16px] text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-forest focus:bg-white sm:px-3 sm:py-2 sm:text-[12px]"
                    />
                  </label>

                  {createError ? (
                    <p role="alert" className="text-[12px] font-medium text-[#b4503e] sm:text-[11px]">
                      {createError}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:border-t-0 sm:px-6 sm:pb-6 sm:pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[44px] flex-1 rounded-xl border border-line px-3.5 py-2 text-[13px] font-medium text-ink hover:bg-tray sm:min-h-0 sm:flex-none sm:text-[12px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="min-h-[44px] flex-1 rounded-xl bg-ink px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 sm:min-h-0 sm:flex-none sm:text-[12px] sm:font-medium"
                  >
                    {creating ? "Creating..." : "Create project"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
